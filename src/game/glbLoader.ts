import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface GlbNormalizeOptions {
  /** Target longitudinal length along Z axis in world meters */
  length: number;
  /** Optional maximum width along X axis in world meters */
  maxWidth?: number;
}

/**
 * Recursively disposes all geometries, materials, and texture maps on a Three.js Object3D.
 */
export function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        for (const val of Object.values(mat)) {
          if (val && typeof val === 'object' && 'isTexture' in val) {
            (val as THREE.Texture).dispose();
          }
        }
        mat.dispose();
      }
    }
  });
}

/**
 * Loads a user-provided Blender `.glb` / `.gltf` file strictly client-side via Object URL,
 * automatically aligns its longest axis along Z, scales proportionally to target vehicle meters,
 * centers X/Z at 0, and rests the lowest point cleanly on Y = 0.
 */
export async function loadBlenderGlbFromFile(
  file: File,
  opts: GlbNormalizeOptions,
): Promise<THREE.Group> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
    throw new Error('Format file harus .glb atau .gltf hasil ekspor Blender.');
  }

  const objectUrl = URL.createObjectURL(file);
  const loader = new GLTFLoader();

  try {
    const gltf = await loader.loadAsync(objectUrl);
    const rawRoot = gltf.scene || gltf.scenes[0];
    if (!rawRoot) {
      throw new Error('File GLB tidak memiliki objek 3D.');
    }

    const wrapper = new THREE.Group();
    const inner = new THREE.Group();
    inner.add(rawRoot);
    wrapper.add(inner);

    wrapper.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(inner);
    if (rawBox.isEmpty()) {
      throw new Error('Model 3D kosong atau tidak memiliki mesh.');
    }

    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

    // If Blender model was exported facing +X / -X, rotate 90° around Y so longitudinal length is along Z
    if (rawSize.x > rawSize.z * 1.15) {
      inner.rotation.y = Math.PI / 2;
      inner.updateMatrixWorld(true);
    }

    const orientedBox = new THREE.Box3().setFromObject(inner);
    const orientedSize = new THREE.Vector3();
    orientedBox.getSize(orientedSize);

    const baseLen = Math.max(0.05, orientedSize.z);
    let scale = opts.length / baseLen;
    if (opts.maxWidth && orientedSize.x * scale > opts.maxWidth) {
      scale = opts.maxWidth / Math.max(0.05, orientedSize.x);
    }
    scale = THREE.MathUtils.clamp(scale, 0.005, 250);
    inner.scale.setScalar(scale);
    inner.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(inner);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);

    // Center X and Z cleanly at origin, and place tires/bogies flush on Y = 0
    inner.position.set(-center.x, -scaledBox.min.y, -center.z);
    wrapper.updateMatrixWorld(true);

    wrapper.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const m = node as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });

    return wrapper;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
