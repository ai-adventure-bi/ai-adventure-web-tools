import {buildGeometry,effectiveParams} from '../topbot/js/top-geometry.js';
import {Mesh,MeshStandardMaterial} from '../topbot/vendor/three.module.js';
import {meshThumbnail} from '../3d-lab/lab/creation-thumbnail.js';
import {chat as topbotChat} from '../topbot/server.mjs';
import {generateOttoImage,downloadOttoImage} from '../3d-lab/lab/heyotto.mjs';
import {accountTripo} from '../3d-lab/lab/account-tripo.mjs';
import {validateLabProject,validateLabPrintProject,renderLabThumbnail} from '../3d-lab/lab/api.mjs';
import {validateRecipe} from '../topbot/js/recipe-validation.js';
import {createHandler} from '../web-hq/api/index.mjs';
export default createHandler({basePath:'/web-hq',environment:()=>({
 STUDIO_ML_PREVIEW:process.env.WEB_HQ_ML_PREVIEW==='1'?'1':'0',
 QUAKE_BACKEND_URL:process.env.QUAKE_BACKEND_URL,
 QUAKE_PROXY_TOKEN:process.env.QUAKE_PROXY_TOKEN,
 STUDIO_SUNDIAL_PREVIEW:process.env.WEB_HQ_SUNDIAL_ORIGIN?'1':'0',
 STUDIO_SUNDIAL_ORIGIN:process.env.WEB_HQ_SUNDIAL_ORIGIN,
 STUDIO_SUNDIAL_SECRET:process.env.WEB_HQ_SUNDIAL_SECRET,
 STUDIO_SUNDIAL_STORY:process.env.WEB_HQ_SUNDIAL_STORY,
 topbotChat,generateOttoImage,downloadOttoImage,
 STUDIO_TOPBOT_ACCOUNTS:process.env.WEB_HQ_TOPBOT_ACCOUNTS,
 validateTopbotRecipe:validateRecipe,
 renderTopThumbnail(recipe){
  const params=validateRecipe(recipe);
  const mesh=new Mesh(buildGeometry(effectiveParams(params)),new MeshStandardMaterial({color:params.color}));
  try{return meshThumbnail([mesh]);}finally{mesh.geometry.dispose();mesh.material.dispose();}
 },
 STUDIO_LAB_ACCOUNTS:process.env.WEB_HQ_LAB_ACCOUNTS,
 validateLabProject,renderLabThumbnail,
 validateLabPrintProject,
 labTripo:accountTripo(process.env.WEB_HQ_TRIPO_API_KEY),
 DATABASE_URL:process.env.WEB_HQ_DATABASE_URL,
 SUPABASE_URL:process.env.WEB_HQ_SUPABASE_URL,
 SUPABASE_SECRET_KEY:process.env.WEB_HQ_SUPABASE_SECRET_KEY,
 STUDIO_SHARED_SESSION:process.env.WEB_HQ_SHARED_SESSION??'1',
 STUDIO_SETUP_TOKEN:process.env.WEB_HQ_SETUP_TOKEN,
 HEYOTTO_MODEL:process.env.WEB_HQ_HEYOTTO_MODEL||'heyotto-code',
 HEYOTTO_APP_ID:process.env.WEB_HQ_HEYOTTO_APP_ID,
 HEYOTTO_TIMEOUT_MS:process.env.WEB_HQ_HEYOTTO_TIMEOUT_MS||'180000'
})});
