import { defineConfig } from "zotero-plugin-scaffold";
import pkg from "./package.json";

export default defineConfig({
  source: ["src", "addon"],
  dist: ".scaffold/build",
  name: pkg.config.addonName,
  id: pkg.config.addonID,
  namespace: pkg.config.addonRef,
  updateURL:
    "https://github.com/liuuang/citethefolder/releases/download/release/{{updateJson}}",
  xpiDownloadLink:
    "https://github.com/liuuang/citethefolder/releases/download/v{{version}}/{{xpiName}}.xpi",

  build: {
    assets: ["addon/**/*.*"],
    define: {
      ...pkg.config,
      author: pkg.author,
      description: pkg.description,
      homepage: pkg.homepage,
      buildVersion: pkg.version,
      buildTime: "{{buildTime}}",
    },
    prefs: {
      prefix: pkg.config.prefsPrefix,
    },
    esbuildOptions: [
      {
        entryPoints: ["src/index.ts"],
        define: {
          __env__: `"${process.env.NODE_ENV}"`,
        },
        bundle: true,
        // Zotero 10 基于 Firefox 140 ESR。
        target: "firefox140",
        outfile: `.scaffold/build/addon/content/scripts/${pkg.config.addonRef}.js`,
      },
      {
        // 导图界面运行在 iframe 中（侧栏与标签页共用），单独打包并生成 app.css。
        entryPoints: ["src/ui/main.tsx"],
        define: {
          "process.env.NODE_ENV": `"production"`,
        },
        bundle: true,
        jsx: "automatic",
        target: "firefox140",
        outfile: ".scaffold/build/addon/content/ui/app.js",
      },
    ],
  },
});
