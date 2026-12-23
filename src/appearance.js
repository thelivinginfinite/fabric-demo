export const styles = ['Long','Buns','Buzzed female','Buzzed','Simple parted']
export const hairMeshes = ['Long','Buns','BuzzedFemale','Buzzed','SimpleParted']
export const colors = {Original:'#90918e', Silver:'#bac0ce', Black:'#24232b', Chestnut:'#623726', Copper:'#ac4f2e', Blonde:'#dfb979'}
export const tones = {
  Fair: ['#f3c5aa', 2.03,2.81,3.89],
  Light: ['#e2a784', 1.76,2.07,2.45],
  Golden: ['#cf8f61', 1.54,1.61,1.42],
  Tan: ['#b57551', 1.28,1.25,1.18],
  Original: ['#94593b', 1,1,1],
  Deep: ['#633824', .54,.48,.5],
  Ebony: ['#42251e', .29,.27,.33]
}
export const armorPieces = {
  Head_Armet:'Helmet', Acc_Pauldrons_Round:'Pauldrons', Body_Armor:'Breastplate',
  Arms:'Arm guards', Arms_Bracer:'Bracers', Female_Legs:'Knight pants', Female_Feet:'Boots'
}
export const defaults = {style:0, color:'Blonde', tone:'Fair', outfit:'Armored', armor:Object.keys(armorPieces).join(',')}
export const look = {...defaults}

