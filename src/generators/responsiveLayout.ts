import type { CanvasElement } from '../types/editor';

export interface ResponsiveLayout {
  reflowText?: boolean;
  backgroundIds: string[];
  surfaceIds: string[];
  footerIds: string[];
}

export function groupFlowRows(elements: CanvasElement[]) {
  const rows: { top: number; bottom: number; elements: CanvasElement[] }[] = [];
  for (const element of [...elements].filter(el => !el.hidden).sort((a, b) => a.y - b.y)) {
    const row = rows.at(-1);
    if (row && element.y < row.bottom) {
      row.elements.push(element);
      row.bottom = Math.max(row.bottom, element.y + element.height);
    } else rows.push({ top: element.y, bottom: element.y + element.height, elements: [element] });
  }
  for (const row of rows) row.elements.sort((a, b) => a.zIndex - b.zIndex);
  return rows;
}

export function responsiveJsx(
  elements: CanvasElement[], layout: ResponsiveLayout,
  render: (el: CanvasElement) => string, nameOf: (el: CanvasElement) => string,
) {
  const backgrounds = elements.filter(el => layout.backgroundIds.includes(el.id) ||
    (el.type === 'image' && el.isPageBackground && !layout.surfaceIds.includes(el.id) && !layout.footerIds.includes(el.id)));
  const surfaces = elements.filter(el => layout.surfaceIds.includes(el.id));
  const footer = elements.filter(el => layout.footerIds.includes(el.id));
  const content = elements.filter(el => ![...backgrounds, ...surfaces, ...footer].includes(el));
  const rowsJsx = (items: CanvasElement[], keepTop: boolean) => {
    let previous = keepTop ? 0 : Math.min(...items.map(el => el.y), 0);
    return groupFlowRows(items).map((row, index) => {
      const gap = index === 0 && !keepTop ? 0 : Math.max(0, row.top - previous);
      previous = row.bottom;
      const children = row.elements.map(el => {
        const name = nameOf(el) + (el.type === 'text' ? 'Box' : '');
        const top = el.y - row.top;
        const textRects = row.elements.filter(e => e.type === 'text').map(e => ({id:e.id,x:e.x,y:e.y-row.top,width:e.width,height:e.height}));
        const rect = {x:el.x,y:top,width:el.width,height:el.height};
        const offset = layout.reflowText ? ' + textOffset(' + JSON.stringify(rect) + ', ' + JSON.stringify(textRects) + ', heights, s)' : '';
        const grow = el.type === 'text';
        const fill = el.type === 'button';
        const override = `{ top: s(${top})${offset}${grow ? `, height: 'auto', minHeight: s(${el.height})` : fill ? (el.text ? `, height: Math.max(s(${el.height}), (heights[${JSON.stringify(el.id)}] ?? 0) - s(${top}))` : '') : ''} }`;
        let jsx = render(el).replace(`style={styles.${name}}`, `style={[styles.${name}, ${override}]}`).replace(`          styles.${name},`, `          styles.${name}, ${override},`);
        if (el.type === 'image' && !layout.reflowText) jsx = jsx.replace('resizeMode="stretch"', 'resizeMode="contain"');
        if (grow) jsx = jsx.replace('<Text', `<Text onLayout={event => report(${JSON.stringify(el.id)}, ${layout.reflowText ? "" : `s(${top}) + `}event.nativeEvent.layout.height)}`);
        if (fill && el.text) jsx = jsx.replace('<Text style=', `<Text onLayout={event => report(${JSON.stringify(el.id)}, s(${top}) + event.nativeEvent.layout.height + s(${el.text.length === 1 ? 0 : 16}))} style=`);
        return jsx;
      }).join('\n');
      return `<FlowRow key={${JSON.stringify('row-' + row.elements[0].id)}} minimum={s(${row.bottom - row.top})} rects={${JSON.stringify(row.elements.filter(e => e.type === "text").map(e => ({id:e.id,x:e.x,y:e.y-row.top,width:e.width,height:e.height})))}} reflow={${!!layout.reflowText}} scale={s} gap={s(${gap})}>{(report, rowHeight, heights) => <>${children}</>}</FlowRow>`;
    }).join('\n');
  };
  const backgroundJsx = backgrounds.map(el => render(el).replace(`style={styles.${nameOf(el)}}`, `style={[StyleSheet.absoluteFill, { opacity: ${el.opacity} }]}`).replace(/resizeMode="[^"]+"/, 'resizeMode="cover"')).join('\n');
  const surfaceJsx = surfaces.map(el => render(el).replace(`style={styles.${nameOf(el)}}`, `style={[styles.${nameOf(el)}, { top: s(${el.y}), height: 'auto', bottom: 0, width: '100%' }]}`).replace(/resizeMode="[^"]+"/, 'resizeMode="cover"')).join('\n');
  return `${backgroundJsx}
      <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }}>
        <ScrollView testID="responsive-scroll" style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} contentInsetAdjustmentBehavior="never">
          <View style={{ width: contentWidth, alignSelf: 'center', paddingBottom: s(16) }}>
            ${surfaceJsx}
            ${rowsJsx(content, true)}
          </View>
        </ScrollView>
        ${footer.length ? `<View testID="responsive-footer" style={{ backgroundColor: '#FFF5E2', paddingTop: s(8), paddingBottom: s(8) }}>
          <View style={{ width: contentWidth, alignSelf: 'center' }}>${rowsJsx(footer, false)}</View>
        </View>` : ''}
      </View>`;
}

export const flowRowSource = `
type ReportHeight = (id: string, height: number) => void;
type TextRect = { id?: string; x: number; y: number; width: number; height: number };
function textOffset(rect: TextRect, texts: TextRect[], heights: Record<string, number>, s: (n: number) => number) {
  const rows: Record<string, number> = {};
  for (const t of texts) {
    if (t.y + t.height > rect.y + 0.5 || t.x >= rect.x + rect.width || t.x + t.width <= rect.x) continue;
    const extra = Math.max(0, (heights[t.id!] ?? s(t.height)) - s(t.height));
    rows[Math.round(t.y)] = Math.max(rows[Math.round(t.y)] ?? 0, extra);
  }
  return Object.values(rows).reduce((a,b) => a+b,0);
}
function FlowRow({ minimum, gap, children, rects, reflow, scale }: {
  rects: TextRect[]; reflow: boolean; scale: (n:number)=>number;
  minimum: number; gap: number;
  children: (report: ReportHeight, rowHeight: number, heights: Record<string, number>) => React.ReactNode;
}) {
  const [heights, setHeights] = React.useState<Record<string, number>>({});
  const report: ReportHeight = (id, height) => setHeights(previous =>
    Math.abs((previous[id] ?? 0) - height) < 0.5 ? previous : { ...previous, [id]: height });
  const rowHeight = reflow ? minimum + textOffset({x:0,y:100000,width:100000,height:0}, rects, heights, scale) : Math.max(minimum, ...Object.values(heights));
  return <View style={{ position: 'relative', height: rowHeight, marginTop: gap }}>{children(report, rowHeight, heights)}</View>;
}
`;
