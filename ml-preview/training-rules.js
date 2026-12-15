export const MIN_EXAMPLES=8;
export const BACKGROUND_NAME='Background noise';
export function isBackground(name){return typeof name==='string'&&name.trim().toLowerCase()===BACKGROUND_NAME.toLowerCase();}
export function trainingIssue(mode,classes){
 if(classes.length<2)return 'Add at least two classes.';
 if(mode==='sound'&&classes.filter(c=>isBackground(c.name)).length!==1)return 'Sound models need exactly one Background noise class.';
 if(classes.some(c=>c.examples.length<MIN_EXAMPLES))return 'Collect at least '+MIN_EXAMPLES+' samples for every class.';
 return '';
}
