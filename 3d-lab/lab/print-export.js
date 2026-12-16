import * as THREE from '../vendor/three.module.js';
import {STLExporter} from '../vendor/STLExporter.js';

export function exportWorkshopSTL(meshes) {
  const group = new THREE.Group();
  for (const mesh of meshes) {
    mesh.visible = true;
    group.add(mesh);
  }
  group.updateMatrixWorld(true);
  return new STLExporter().parse(group,{binary:true});
}
