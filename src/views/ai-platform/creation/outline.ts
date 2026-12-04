/** Keep the heading/list structure. Markmap receives text-only labels rather than generated HTML. */
type OutlineNode = { content: string; children: OutlineNode[] }

const escapeLabel = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function textOutline(markdown: string): OutlineNode {
  const container: OutlineNode = { content: '主题', children: [] }
  const stack = [{ level: 0, node: container }]
  let heading = 0
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('```') || line.startsWith('~~~')) continue
    const title = /^(#{1,6})\s+(.+)$/.exec(line)
    const bullet = /^(\s*)(?:[-*+]\s+|\d+[.)]\s+)(.*)/.exec(raw)
    const label = title?.[2] ?? bullet?.[2] ?? line
    if (title) heading = title[1].length
    const level = title
      ? heading
      : heading + 1 + (bullet ? Math.min(10, Math.floor(bullet[1].length / 2)) : 0)
    while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop()
    const node = { content: escapeLabel(label.replace(/\*\*(.*?)\*\*/g, '$1')), children: [] }
    stack[stack.length - 1].node.children.push(node)
    stack.push({ level, node })
  }
  return container.children.length === 1 ? container.children[0] : container
}
