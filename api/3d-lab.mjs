export default function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 return res.status(410).json({error:'Open 3D Lab and sign in to Studio to use account models.'});
}
