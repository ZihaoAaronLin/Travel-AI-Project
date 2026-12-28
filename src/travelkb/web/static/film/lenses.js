// 片头每张照片是拿什么镜头拍的。人往前走、抬头的时候，照它自己的透视去变，看着才像真的站在那儿，见 plates.js。
// long 焦距、cx cy 正前方落在哪儿，都是照片宽的几成；tall 高是宽的几成
export const LENSES = {
  angel: {long: 1.6, cx: 0.5, cy: 0.42, tall: 1.0704},
  front: {long: 0.72, cx: 0.5, cy: 0.365, tall: 0.5986},
  nave: {long: 1.2, cx: 0.5, cy: 0.75, tall: 1.5},
  above: {long: 0.75, cx: 0.5, cy: 0.375, tall: 0.75},
  disc: {long: 0.9, cx: 0.526, cy: 0.3716, tall: 0.6668},
};
