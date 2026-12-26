# 施坦威的录音

一架 Steinway B 型三角琴，用得到的 37 个键，一键一条，常用的 11 个键两条。
另外两条 `wood` 是一小块木头，当表针的滴答，出自同一套库。
录音来自 [Versilian Community Sample Library](https://github.com/sgossner/VCSL)，许可是 CC0，等于放进了公有领域，
随便用，不用署名；写在这里是为了说清来历。原文见 `LICENSE`。

原来的录音是踩着延音踏板、一个键响到底的 24 位 WAV，隔一个全音录一个键，一共 770 MB。我们裁短、移好半音、
把响度调齐，压成 mp3，一共 4 MB。每个文件从哪条来、怎么裁的，表在 `scripts/steinway_samples.py`，照着能重做。

文件名里的 s 是升号，末尾的 a、b 是同一个键的两条录音。不要手改。
指纹（全部 mp3 按名字排好，名字和内容连在一起算 sha256），测试会核对：

    cbc86954a3ff25d030346c6fb8856b8378f033fd8359ffbc1f44753c88e000b6
