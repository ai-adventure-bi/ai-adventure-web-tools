export const ML_DATASET_MAX_BYTES=3900000;
export function requestBodyLimit(path,method){
 if(method==='POST'&&path==='/api/studio/ml/datasets')return ML_DATASET_MAX_BYTES;
 if(/^\/api\/projects\/[^/]+\/media$/.test(path))return 4400000;
 if(path==='/api/studio/lab3d')return 4050000;
 if(path==='/api/studio/lab3d/images')return 2850000;
 return 650000;
}
