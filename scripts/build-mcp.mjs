// 把 MCP 服务和命令行打包成两个独立的 .mjs 文件，运行时只需要 Node 20+，不依赖 node_modules。
import { build } from "esbuild";

const common = {
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  sourcemap: false,
  legalComments: "none",
  banner: {
    js: "import { createRequire as __rfCreateRequire } from 'node:module'; const require = __rfCreateRequire(import.meta.url);",
  },
  logLevel: "info",
};

await build({ ...common, entryPoints: ["mcp/server.ts"], outfile: "dist/revisionflow-mcp.mjs" });
await build({ ...common, entryPoints: ["mcp/cli.ts"], outfile: "dist/revisionflow-cli.mjs" });
