# CiteTheFolder

CiteTheFolder 是一个 Zotero 10 插件，可以用思维导图或矩形树图浏览和管理分类与文献。

## 安装

1. 从 [GitHub Releases](https://github.com/liuuang/citethefolder/releases/latest) 下载 `cite-the-folder.xpi`。
2. 在 Zotero 中打开 **工具 → 插件**，点击右上角的齿轮，选择 **从文件安装插件**，然后选中下载的 `.xpi` 文件。
3. 从 **工具** 菜单打开 CiteTheFolder 导图标签页或切换左侧导图预览，也可以右键点击一个分类，在导图中打开它。

## 功能

- 在思维导图和矩形树图之间切换，搜索分类、文献和作者。
- 拖动节点调整分类结构或移动文献。按住 `Ctrl` 拖动文献，可将同一条目添加到另一个分类。
- 给导图节点添加批注，将分类大纲和批注同步到 Zotero 笔记。

## 开发

使用 Node.js 24 安装依赖并构建。

```sh
npm ci
```

```sh
npm test
```

```sh
npm run build
```

安装包输出到 `.scaffold/build/cite-the-folder.xpi`。本地调试时，复制 `.env.example` 为 `.env`，填写 Zotero 可执行文件路径和独立的调试目录，再运行 `npm start`。

## 许可证

[GNU Affero General Public License v3.0 only](LICENSE)
