# 第三方库

`steinway/` 是琴的录音，`penelope/` 是一尊雕像的扫描，各有自己的说明。

`fonts/` 是两套字体，只取了拉丁字母和数字，中文用电脑自带的宋体。都是 SIL Open Font License 1.1，许可原文在旁边：

- `garamond.woff2`、`garamond-ext.woff2`：[EB Garamond](https://github.com/octaviopardo/EBGaramond12)，照 16 世纪加拉蒙的字样重刻，
  取自 npm 上的 `@fontsource/eb-garamond` 6.0.1
- `cinzel.woff2`：[Cinzel](https://github.com/NDISCOVER/Cinzel)，照古罗马碑刻的大写字母画的，取自 `@fontsource/cinzel` 6.0.0

`three.js` 是 [three.js](https://threejs.org) 0.187.0 打包出来的一个文件，MIT 许可，原文见 `LICENSE`。
网页不从网上加载任何东西，所以整个放在仓库里。不要手改。

指纹（sha256），测试会核对：

    33f39e7d45f72c122e224418937d36ea827d60c67388eab7105554ead001a64a

要升级或者多用几样东西：改 `entry.js`，换个空目录打包，再把上面的指纹换掉。

    npm install three@0.187.0 esbuild@0.28.2
    npx esbuild entry.js --bundle --format=esm --minify --legal-comments=inline --outfile=three.js
