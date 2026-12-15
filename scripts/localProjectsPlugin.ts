import type { Plugin } from 'vite';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const prefix = '/__local-projects';
const validName = /^[a-zA-Z0-9_-]+$/;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

// The local folder is the source of truth. Browser projects remain in IndexedDB.
export function localProjectsPlugin(): Plugin {
  return {
    name: 'local-project-folders',
    configureServer(server) {
      const root = path.resolve(server.config.root, 'local-projects');
      let writes = Promise.resolve();
      const inside = async (relative: string) => {
        const target = path.resolve(root, relative);
        const rel = path.relative(root, target);
        if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('Invalid path');
        const realRoot = await fs.realpath(root);
        const realTarget = await fs.realpath(target);
        const realRel = path.relative(realRoot, realTarget);
        if (realRel.startsWith('..') || path.isAbsolute(realRel)) throw new Error('Invalid path');
        return target;
      };
      const read = async (folder: string) => {
        if (!validName.test(folder)) throw new Error('Invalid project name');
        const filename = await inside(`${folder}/project.json`);
        const raw = await fs.readFile(filename, 'utf8');
        const project = JSON.parse(raw);
        if (!project.canvas || !Array.isArray(project.elements)) throw new Error(`Invalid project: ${folder}`);
        let revisionInput = raw;
        for (const page of project.pages ?? []) {
          if (!validName.test(page.id)) throw new Error('Invalid page id');
          if (page.runtime) {
            const sourcePath = await inside(`${folder}/pages/${page.id}.tsx`);
            page.runtime.source = await fs.readFile(sourcePath, 'utf8');
            revisionInput += page.runtime.source;
          }
        }
        project.id = `local:${folder}`;
        return { folder, project, revision: digest(revisionInput) };
      };
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (!url.pathname.startsWith(prefix + '/')) return next();
        const reply = (status: number, value: unknown) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(value));
        };
        try {
          // No remote origins may read or change local documents.
          if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return reply(403, { error: 'Origin rejected' });
          const tail = decodeURIComponent(url.pathname.slice(prefix.length + 1));
          if (req.method === 'GET' && tail === 'projects') {
            await fs.mkdir(root, { recursive: true });
            const dirs = await fs.readdir(root, { withFileTypes: true });
            const projects = [];
            for (const dir of dirs) {
              if (!dir.isDirectory() || !validName.test(dir.name)) continue;
              try { projects.push(await read(dir.name)); }
              catch (error) { return reply(500, { error: `读取 ${dir.name} 失败：${String(error)}` }); }
            }
            return reply(200, projects);
          }
          if (req.method === 'GET' && tail.includes('/assets/')) {
            const filename = await inside(tail);
            const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2' }[path.extname(filename).toLowerCase()];
            if (!mime) return reply(404, { error: 'Unsupported asset' });
            res.setHeader('Content-Type', mime);
            res.setHeader('Cache-Control', 'no-cache');
            res.end(await fs.readFile(filename));
            return;
          }
          if (req.method !== 'PUT' || !validName.test(tail)) return reply(404, { error: 'Not found' });
          if (!req.headers['content-type']?.startsWith('application/json')) return reply(415, { error: 'JSON required' });
          const chunks: Buffer[] = [];
          let size = 0;
          for await (const chunk of req) {
            size += chunk.length;
            if (size > 64 * 1024 * 1024) return reply(413, { error: 'Project exceeds 64 MB' });
            chunks.push(chunk);
          }
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          const job = writes.catch(() => {}).then(async () => {
            const before = await read(tail);
            if (req.headers['if-match'] !== before.revision) return reply(409, { error: '磁盘项目已被修改，请先导出当前编辑备份，再刷新读取新版，避免覆盖。' });
            const project = body.project;
            if (project?.id !== `local:${tail}` || !project.canvas || !Array.isArray(project.elements)) return reply(400, { error: 'Invalid document' });
            const dir = await inside(tail);
            await fs.mkdir(path.join(dir, 'pages'), { recursive: true });
            // Validate every destination before writing anything.
            for (const [id, source] of Object.entries(body.sources ?? {})) {
              if (!validName.test(id) || typeof source !== 'string') throw new Error('Invalid page source');
            }
            const pagesDir = await inside(`${tail}/pages`);
            for (const [id, source] of Object.entries(body.sources ?? {})) {
              const filename = path.join(pagesDir, `${id}.tsx`);
              await fs.writeFile(filename + '.tmp', source as string, 'utf8');
              await fs.rename(filename + '.tmp', filename);
            }
            const filename = path.join(dir, 'project.json');
            await fs.writeFile(filename + '.tmp', JSON.stringify(project, null, 2), 'utf8');
            await fs.rename(filename + '.tmp', filename);
            return reply(200, { revision: (await read(tail)).revision });
          });
          writes = job.then(() => {}, () => {});
          await job;
        } catch (error) { reply(500, { error: String(error) }); }
      });
    },
  };
}
