// 片头每张照片是拿什么镜头拍的，按它自己的透视才能把盒子搭对，见 plates.js。
// long 焦距、cx cy 正前方落在哪儿，都是照片宽的几成；tall 高是宽的几成；water 水面在画面多高以下
export const LENSES = {
  river: {long: 0.76, cx: 0.5, cy: 0.27, tall: 0.5297, water: 1},
  bridge: {long: 0.667, cx: 0.509, cy: 0.391, tall: 0.6667},
  angel: {long: 1.6, cx: 0.5, cy: 0.42, tall: 1.0704},
  front: {long: 0.72, cx: 0.5, cy: 0.365, tall: 0.5986},
  nave: {long: 1.2, cx: 0.5, cy: 0.75, tall: 1.5},
  above: {long: 0.75, cx: 0.5, cy: 0.375, tall: 0.75},
  disc: {long: 0.9, cx: 0.526, cy: 0.3716, tall: 0.6668},
};
