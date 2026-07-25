// LLMs answer in markdown no matter how firmly the prompt asks otherwise, and <Text>
// renders the syntax literally — "**Day 1**" shows the asterisks. This flattens a reply
// to readable plain text. Order matters: block constructs first, then bold, then italic.
// ponytail: not a markdown parser — if the coach ever needs tables or real rich text,
// swap this for react-native-markdown-display rather than growing the regex chain.
export function plain(md: string): string {
  return md
    .replace(/```[\w-]*\r?\n?([\s\S]*?)```/g, "$1")        // fenced code → its contents
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")                  // images: drop entirely
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")        // links → "text (url)"
    .replace(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/gm, (_, t: string) => t.toUpperCase())
    .replace(/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/gm, "")     // horizontal rules
    .replace(/^(\s*)[-*+]\s+/gm, "$1• ")                   // bullets → a bullet glyph
                                                           // ("1." lists already read fine)
    .replace(/^\s{0,3}>\s?/gm, "")                         // block quotes
    .replace(/(\*\*|__)(.+?)\1/gs, "$2")                   // bold
    .replace(/(?<![*\w])\*(?!\s)([^*\n]+?)(?<!\s)\*(?!\*)/g, "$1")   // *italic*
    .replace(/(?<![_\w])_(?!\s)([^_\n]+?)(?<!\s)_(?!\w)/g, "$1")     // _italic_
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
