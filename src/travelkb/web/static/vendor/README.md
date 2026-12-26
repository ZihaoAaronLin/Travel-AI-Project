# 第三方库

`steinway/` 是琴的录音，另有自己的说明。

`three.js` 是 [three.js](https://threejs.org) 0.187.0 打包出来的一个文件，MIT 许可，原文见 `LICENSE`。
网页不从网上加载任何东西，所以整个放在仓库里。不要手改。

指纹（sha256），测试会核对：

    33f39e7d45f72c122e224418937d36ea827d60c67388eab7105554ead001a64a

要升级或者多用几样东西：改 `entry.js`，换个空目录打包，再把上面的指纹换掉。

    npm install three@0.187.0 esbuild@0.28.2
    npx esbuild entry.js --bundle --format=esm --minify --legal-comments=inline --outfile=three.js
