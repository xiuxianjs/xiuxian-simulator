// Fixed artwork only. Keep player data out of public image URLs.
export const koiImages = {
  锦鲤衔笺: { url: 'https://oss-files.alemonjs.com/xiuxian/xiuxian/spring-2027/1228/letter-d142d72477ffc701.png', width: 1000, height: 500 },
  赤尾: { url: 'https://oss-files.alemonjs.com/xiuxian/xiuxian/spring-2027/1228/red-033e40d3cf210420.png', width: 600, height: 970 },
  金鳞: { url: 'https://oss-files.alemonjs.com/xiuxian/xiuxian/spring-2027/1228/gold-7d2f9ce8ce51569d.png', width: 600, height: 970 },
  银尾: { url: 'https://oss-files.alemonjs.com/xiuxian/xiuxian/spring-2027/1228/silver-b6313c8343b9d99d.png', width: 600, height: 970 },
  三色合绘: { url: 'https://oss-files.alemonjs.com/xiuxian/xiuxian/spring-2027/1228/collection-97d959d375cd7a5f.png', width: 1000, height: 680 }
} as const;

export type KoiArt = keyof typeof koiImages;
