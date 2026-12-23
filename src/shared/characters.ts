export type HeadgearType =
  | 'none'
  | 'cap'
  | 'hardhat'
  | 'beanie'
  | 'fedora'
  | 'police_cap'
  | 'headphones'
  | 'visor'
  | 'beret'
  | 'bandana'
  | 'hood'
  | 'glasses_hair';

export type AccessoryType =
  | 'none'
  | 'backpack'
  | 'tie'
  | 'vest'
  | 'toolbelt'
  | 'scarf'
  | 'badge'
  | 'satchel'
  | 'apron'
  | 'coat';

export interface CharacterDef {
  id: number;
  name: string;
  tag: string;
  skinColor: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  shoeColor: string;
  accentColor: string;
  headgear: HeadgearType;
  accessory: AccessoryType;
  buildScale: number; // width multiplier 0.92..1.10
  heightScale: number; // height multiplier 0.94..1.07
  hasBeard?: boolean;
  hasGlasses?: boolean;
  isLongHair?: boolean;
  roughness?: number;
}

// 24 distinct articulated 3D characters — randomly assigned so everyone in a match is unique
export const CHARACTER_CATALOG: CharacterDef[] = [
  { id: 0, name: 'Kerem', tag: 'Sarı Mont', skinColor: '#e2b48e', hairColor: '#2c221b', shirtColor: '#c9972c', pantsColor: '#2b3440', shoeColor: '#1e1b18', accentColor: '#e8d7a6', headgear: 'beanie', accessory: 'backpack', buildScale: 1.0, heightScale: 1.0 },
  { id: 1, name: 'Defne', tag: 'Zeytin Ceket', skinColor: '#efd0b6', hairColor: '#4c2f21', shirtColor: '#556845', pantsColor: '#282622', shoeColor: '#3b2d22', accentColor: '#d9c598', headgear: 'glasses_hair', accessory: 'scarf', buildScale: 0.94, heightScale: 0.96, hasGlasses: true, isLongHair: true },
  { id: 2, name: 'Emir', tag: 'Baretli Teknisyen', skinColor: '#d6a37c', hairColor: '#1d1a16', shirtColor: '#355470', pantsColor: '#2a3038', shoeColor: '#201c19', accentColor: '#e5a324', headgear: 'hardhat', accessory: 'toolbelt', buildScale: 1.06, heightScale: 1.02, hasBeard: true },
  { id: 3, name: 'Zeynep', tag: 'Bordo Kazak', skinColor: '#f2d2bc', hairColor: '#2a1a15', shirtColor: '#7a2f36', pantsColor: '#242730', shoeColor: '#1b1a1c', accentColor: '#e4d5c7', headgear: 'beret', accessory: 'satchel', buildScale: 0.93, heightScale: 0.95, isLongHair: true },
  { id: 4, name: 'Burak', tag: 'Gri Takım', skinColor: '#e0b08a', hairColor: '#3a2d22', shirtColor: '#4f555c', pantsColor: '#2e3338', shoeColor: '#19191b', accentColor: '#a6332f', headgear: 'none', accessory: 'tie', buildScale: 1.04, heightScale: 1.05, hasGlasses: true },
  { id: 5, name: 'Elif', tag: 'Mavi Yelek', skinColor: '#ecc5a7', hairColor: '#66432a', shirtColor: '#3c6e8c', pantsColor: '#343a40', shoeColor: '#282320', accentColor: '#f0b84b', headgear: 'cap', accessory: 'vest', buildScale: 0.95, heightScale: 0.97 },
  { id: 6, name: 'Mert', tag: 'Lacivert Memur', skinColor: '#cf956c', hairColor: '#1f1a17', shirtColor: '#22364d', pantsColor: '#1b2430', shoeColor: '#111214', accentColor: '#d4b355', headgear: 'police_cap', accessory: 'badge', buildScale: 1.05, heightScale: 1.03 },
  { id: 7, name: 'Selin', tag: 'Krem Palto', skinColor: '#f3d6c1', hairColor: '#8d643d', shirtColor: '#b9aa8b', pantsColor: '#3d332a', shoeColor: '#463324', accentColor: '#6e4e34', headgear: 'none', accessory: 'coat', buildScale: 0.94, heightScale: 0.99, isLongHair: true },
  { id: 8, name: 'Kaan', tag: 'Turuncu İş Tulumu', skinColor: '#dba983', hairColor: '#2c2520', shirtColor: '#b85c27', pantsColor: '#3f3830', shoeColor: '#231e19', accentColor: '#d8e05a', headgear: 'hardhat', accessory: 'vest', buildScale: 1.08, heightScale: 1.01, hasBeard: true },
  { id: 9, name: 'Ece', tag: 'Mor Kulaklık', skinColor: '#e8c1a2', hairColor: '#241c24', shirtColor: '#5c416e', pantsColor: '#23202a', shoeColor: '#d8d4cc', accentColor: '#90c2b4', headgear: 'headphones', accessory: 'backpack', buildScale: 0.92, heightScale: 0.94 },
  { id: 10, name: 'Arda', tag: 'Yeşil Kapüşon', skinColor: '#d8a682', hairColor: '#1d1915', shirtColor: '#335947', pantsColor: '#222624', shoeColor: '#32302d', accentColor: '#d9c9a3', headgear: 'hood', accessory: 'backpack', buildScale: 1.01, heightScale: 1.0 },
  { id: 11, name: 'Melis', tag: 'Beyaz Önlük', skinColor: '#f0cdb5', hairColor: '#3e291d', shirtColor: '#d6d2c7', pantsColor: '#36414a', shoeColor: '#24292e', accentColor: '#3d8f82', headgear: 'visor', accessory: 'apron', buildScale: 0.95, heightScale: 0.98, isLongHair: true },
  { id: 12, name: 'Ozan', tag: 'Siyah Şapka', skinColor: '#c78c62', hairColor: '#181513', shirtColor: '#2e2b29', pantsColor: '#1e1c1b', shoeColor: '#121110', accentColor: '#b58d3d', headgear: 'fedora', accessory: 'coat', buildScale: 1.03, heightScale: 1.06, hasBeard: true },
  { id: 13, name: 'Ayşe', tag: 'Terracotta Triko', skinColor: '#dfb08c', hairColor: '#2a1d14', shirtColor: '#a6543a', pantsColor: '#312c27', shoeColor: '#402c1e', accentColor: '#efe1c9', headgear: 'bandana', accessory: 'satchel', buildScale: 0.96, heightScale: 0.95, isLongHair: true },
  { id: 14, name: 'Yusuf', tag: 'Haki Saha', skinColor: '#be8359', hairColor: '#1c1816', shirtColor: '#6f6a46', pantsColor: '#353226', shoeColor: '#29231a', accentColor: '#c8b473', headgear: 'cap', accessory: 'toolbelt', buildScale: 1.07, heightScale: 1.02, hasBeard: true },
  { id: 15, name: 'İrem', tag: 'Gül Kurusu', skinColor: '#f4d9c6', hairColor: '#5c3424', shirtColor: '#9c6368', pantsColor: '#2d2b30', shoeColor: '#241e20', accentColor: '#e9d8cc', headgear: 'glasses_hair', accessory: 'scarf', buildScale: 0.93, heightScale: 0.96, hasGlasses: true },
  { id: 16, name: 'Can', tag: 'Teal Spor', skinColor: '#e4ba96', hairColor: '#402d1e', shirtColor: '#2c7178', pantsColor: '#272e33', shoeColor: '#d9d3c7', accentColor: '#f2b84b', headgear: 'headphones', accessory: 'none', buildScale: 0.99, heightScale: 1.03 },
  { id: 17, name: 'Deniz', tag: 'Hardal Kazak', skinColor: '#d39c73', hairColor: '#241b16', shirtColor: '#b8942e', pantsColor: '#262d36', shoeColor: '#2c221b', accentColor: '#f2ead4', headgear: 'beanie', accessory: 'scarf', buildScale: 0.97, heightScale: 0.99, hasGlasses: true },
  { id: 18, name: 'Tarık', tag: 'Deri Yelek', skinColor: '#ad724a', hairColor: '#151210', shirtColor: '#40342c', pantsColor: '#242322', shoeColor: '#171412', accentColor: '#8d9b9e', headgear: 'bandana', accessory: 'vest', buildScale: 1.09, heightScale: 1.04, hasBeard: true },
  { id: 19, name: 'Buse', tag: 'Krem Şef', skinColor: '#efd0b8', hairColor: '#2c2019', shirtColor: '#ded7c5', pantsColor: '#3a342e', shoeColor: '#241f1b', accentColor: '#9e3630', headgear: 'beret', accessory: 'apron', buildScale: 0.94, heightScale: 0.95 },
  { id: 20, name: 'Sinan', tag: 'Gece Gardiyanı', skinColor: '#d8a680', hairColor: '#29221d', shirtColor: '#2b383d', pantsColor: '#1c2426', shoeColor: '#141718', accentColor: '#c9a646', headgear: 'cap', accessory: 'badge', buildScale: 1.06, heightScale: 1.07, hasBeard: true },
  { id: 21, name: 'Nil', tag: 'Mint Hırka', skinColor: '#f3d6c2', hairColor: '#765134', shirtColor: '#5d9182', pantsColor: '#33302b', shoeColor: '#e2dcd0', accentColor: '#d7c39c', headgear: 'none', accessory: 'satchel', buildScale: 0.92, heightScale: 0.96, isLongHair: true },
  { id: 22, name: 'Alper', tag: 'Kızıl Mont', skinColor: '#e0b08a', hairColor: '#3a2217', shirtColor: '#8c3b2b', pantsColor: '#2b2b2b', shoeColor: '#1d1b18', accentColor: '#d4c39c', headgear: 'hood', accessory: 'toolbelt', buildScale: 1.02, heightScale: 1.01, hasGlasses: true },
  { id: 23, name: 'Gözde', tag: 'İndigo Takım', skinColor: '#cfa07a', hairColor: '#1e1815', shirtColor: '#39416e', pantsColor: '#232638', shoeColor: '#191a24', accentColor: '#e0c06c', headgear: 'visor', accessory: 'tie', buildScale: 0.96, heightScale: 0.99 },
];

export function getCharacterById(id: number): CharacterDef {
  return CHARACTER_CATALOG[((id % CHARACTER_CATALOG.length) + CHARACTER_CATALOG.length) % CHARACTER_CATALOG.length];
}
