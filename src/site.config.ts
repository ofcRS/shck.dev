export const SITE = {
  title: 'shck.dev',
  description: 'shck.dev — developer tools by Aleksandr: ccx, notion-mcp, kleoth, and nvim-acai.',
  author: 'shck',
  url: 'https://shck.dev',
};

/**
 * Tools whose GitHub releases feed /changelog (and the release→draft-post pipeline).
 * Adding a tool = one entry here; its releases.atom is fetched at build time.
 * `page` (optional): the tool's own page here; the home page then links to it instead of GitHub.
 */
export const TOOLS = [
  {
    name: 'ccx',
    repo: 'shck-dev/ccx-context-system',
    accent: '#4f46e5',
    blurb: 'scratch notebook for Claude Code I use daily — per-thread STATE docs that resume where the last session died, plus an INDEX that recompiles itself',
  },
  {
    name: 'notion-mcp',
    repo: 'shck-dev/notion-mcp',
    accent: '#7c3aed',
    blurb: 'Notion MCP server I built: search, export, and import pages as markdown — no OAuth, just a browser cookie',
  },
  {
    name: 'kleoth',
    repo: 'ofcRS/kleoth',
    page: '/apps/kleoth/',
    accent: '#0d9488',
    blurb: 'meeting recorder for macOS with no bot in the call — captures both sides locally, transcribes on-device with Whisper, leaves you a folder of markdown',
  },
  {
    name: 'nvim-acai',
    repo: 'ofcRS/nvim-acai',
    accent: '#0ea5e9',
    blurb: 'AI inline autocomplete for Neovim — ghost text as you type, from any provider you point it at: OpenRouter, OpenAI, Anthropic, or a local Ollama',
  },
] as const;
