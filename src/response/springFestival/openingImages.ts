// Published, immutable PNGs. Replace the content hash when updating artwork.
export const openingImages = {
  开街: 'https://oss-files.alemonjs.com/xiuxian/xiuxian/spring-2027/1227/opening-852d8ed1c9a28554.png',
  山门: 'https://oss-files.alemonjs.com/xiuxian/xiuxian/spring-2027/1227/gate-d1f5b84552dbeb9f.png',
  渡口: 'https://oss-files.alemonjs.com/xiuxian/xiuxian/spring-2027/1227/ferry-b78125dba8a205ea.png',
  长街: 'https://oss-files.alemonjs.com/xiuxian/xiuxian/spring-2027/1227/street-57237c7fc734924e.png'
} as const;

export type OpeningPlace = keyof typeof openingImages;
