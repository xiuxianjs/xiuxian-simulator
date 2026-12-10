const portraitBaseUrl = 'https://oss-files.alemonjs.com/mis/images/xiuxian/spirit-pet-portraits/';
const bloodlineNames = ['fan', 'ling', 'zhen', 'qi', 'shen'];

// Published PNGs use content-addressed paths so a new image never replaces a cached version.
const portraitHashes = new Map<string, string>([
  ['diyuanyanyuan-fan.png', '0fcba4d6e21baa7664767759fbb3cdd82df4d481258218d46486e7dde6368e2d'],
  ['diyuanyanyuan-ling.png', 'd0d9b63ff03123bfe1a791ec67303b481dcc09ce5e62b75e70a0fa799c769919'],
  ['diyuanyanyuan-zhen.png', '446e7ecdc22bcbc0f9dfc96bb44d50c3fa558c4c305fd3d10ca5011950ac1334'],
  ['diyuanyanyuan-qi.png', 'b49b28b2ecb17a9370f03b8dac3bc58bfb3c6763e52117ff774f0e466370caac'],
  ['diyuanyanyuan-shen.png', 'e1fe484b4400bbc41072845875d1ad1b7f4d4073e033f40baf6faddf19782218'],
  ['jinjialu-fan.png', 'b7955fe015c526118499a2c93dc8340e5509e53c97ca60586d4399703f61b55c'],
  ['jinjialu-ling.png', '5d14debe64281eefe59ec46dae222aba2c3f0403f79319c4f7c39f27394ce0cf'],
  ['jinjialu-zhen.png', '0097907691137b8f2a052b48e6624f8484fc070e0fca7c8dc969c57813cf8845'],
  ['jinjialu-qi.png', 'a1ab9643b2a86375f426c267214ecb310a943a465aeb33ebceca84e4fdd2b459'],
  ['jinjialu-shen.png', '9ac784389fca2e43f905d3b0de13172c1bd73787e4082376b1194a378a070ee9'],
  ['mingyuya-fan.png', '3b0115184f1830e29bb72a9465ffe88d09f0b7ecc79646bee9f3ec92a57fc61e'],
  ['mingyuya-ling.png', '302d7a76d2f579c011b9ceb19e27d0f83a0af4ea89aac3c45a3f0c79cb089af2'],
  ['mingyuya-zhen.png', '5d16d4ab0b2654748222fe63abfe040e514e4a8f81b2445aa4bf135b4cae8e77'],
  ['mingyuya-qi.png', 'accdbd217a00b32e766a2f711d5c8f6409778a820547a7cb605312e35de97b44'],
  ['mingyuya-shen.png', 'e284d63305ada7725c11de4271669d0e607831a01a238ee4a20e9bc194ee8933'],
  ['qingyuying-fan.png', '323a7e91d70a074319a5ccc540d0dfce7d76de95bd91649bdac0a9db4b0fa922'],
  ['qingyuying-ling.png', '9ce53ca96f8af4665eb349f8b185bd75a0845a26b86691912443845faf275c33'],
  ['qingyuying-zhen.png', 'e19ec475d3e06b03c50dfbd159587a821d79dc82a50a616bd625384f0538a842'],
  ['qingyuying-qi.png', '7406f18f0d0db7b8437d059bc7da3dd1083358448369f2e5d9d83c017f62ca06'],
  ['qingyuying-shen.png', '654d9d8b29d890f062050a41fba2b83aaba823c9b859ddd8aaee2b244922feec'],
  ['wandudiao-fan.png', '99591b052bb65a74b19a80dd701bb4747386cea24db09c6f6cd7d6e07210045b'],
  ['wandudiao-ling.png', 'cb240e86ff658b7327b1a0a8e0f347cf4bc8bb7f4a563552405b7e38c1fbdc41'],
  ['wandudiao-zhen.png', '2952ba36bab805ee5f13f6d7b5a00eaeb8343a59f26dfb24e3471f2f549ec5cb'],
  ['wandudiao-qi.png', '17eeb19d47648a93d946c38bdf01a8f92098514283cbaf7dfc6df6dc4d7ee841'],
  ['wandudiao-shen.png', '8a1cef9052f7354ed22960fe593eb94d0d98ff59993e64559d214827fa28da2b']
]);

export function homeSpiritPetPortraitUrl(species: string, bloodline: number): string | undefined {
  const bloodlineName = bloodlineNames[bloodline - 1];

  if (!bloodlineName) { return; }

  const fileName = `${species}-${bloodlineName}.png`;
  const hash = portraitHashes.get(fileName);

  if (hash) { return `${portraitBaseUrl}${hash}/${fileName}`; }
}
