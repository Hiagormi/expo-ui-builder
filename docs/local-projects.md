# 本地项目工作流

运行 `npm run dev`。编辑器自动发现 `local-projects/<英文目录名>/project.json`，无需上传图片或导入代码。现有浏览器项目保持原样。

每个目录包含 project.json、assets/ 和 pages/。project.json 使用 BuilderProject 数据结构；项目 ID 由目录确定为 local:<目录名>。页面 ID 只使用英文字母、数字、下划线和连字符。

## 直接制作项目

1. 在 local-projects 下创建目录，生成图片直接写入 assets/。
2. 编写 project.json 的页面和独立元素。previewUrl 使用 `/__local-projects/<目录>/assets/<文件>`；requirePath 使用页面相对图片路径 `../assets/<文件>`。
3. 刷新编辑器首页，新项目自动出现。进入后可拖拽、改字、改尺寸和替换图片。
4. 自动保存或点击保存会写回 project.json，并在 pages/<页面ID>.tsx 生成对应 Expo 代码。磁盘项目中已有的图片文件保留相对路径。在画布上传的图片会以内嵌数据写入本地生成页，便于再次打开。需要独立图片文件时请使用「导出合集 ZIP」。

## 两种页面

- 可视化元素页面：elements 是唯一编辑来源，pages/*.tsx 是生成结果。直接修改布局请改 project.json；不要只改生成的 TSX，否则之后保存会重新生成。此模式支持现有画布的独立图层编辑。
- 源码页面：page.runtime 存在时，从 pages/<页面ID>.tsx 读取 source；runtime.assetMap 将代码图片路径映射到本地 assets URL。可通过现有源码编辑入口继续修改，受现有运行时编辑能力限制，不能保证任意 React 代码都能可视化回写。

## 保存与边界

- 磁盘修改后刷新读取。若编辑器旧版本仍打开，保存会检查版本并拒绝覆盖；先导出当前工程备份，再刷新。
- 本地文件服务随 Vite 开发服务运行；静态 dist 不提供磁盘写回。
- UI 删除只移除浏览器中的条目，不删除磁盘目录；刷新后本地项目会重新出现。需要删除本地项目时明确删除对应目录。
- 首次创建的浏览器空白项目仍保存在浏览器；直接生成的本地项目才自动写回目录。
- 新上传素材可能以内嵌 data URL 保存在 JSON 中；预先生成的图片保留 assets 文件引用。
