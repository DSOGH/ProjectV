/* eslint-disable @typescript-eslint/no-explicit-any */
// Minimal hand-written typings for three@0.170 (loaded at runtime via import map).
// Core math types are typed; scene-graph classes are open (index signature) on purpose.
declare module 'three' {
  type Any = any;

  export class Vector2 {
    constructor(x?: number, y?: number);
    x: number;
    y: number;
    set(x: number, y: number): this;
    [key: string]: Any;
  }
  export class Vector3 {
    constructor(x?: number, y?: number, z?: number);
    x: number;
    y: number;
    z: number;
    set(x: number, y: number, z: number): this;
    copy(v: { x: number; y: number; z: number }): this;
    clone(): Vector3;
    add(v: Vector3): this;
    sub(v: Vector3): this;
    addScaledVector(v: Vector3, s: number): this;
    multiplyScalar(s: number): this;
    normalize(): this;
    length(): number;
    lengthSq(): number;
    distanceTo(v: Vector3): number;
    lerp(v: Vector3, a: number): this;
    lerpVectors(a: Vector3, b: Vector3, t: number): this;
    applyQuaternion(q: Quaternion): this;
    applyMatrix4(m: Matrix4): this;
    applyMatrix3(m: Matrix3): this;
    applyEuler(e: Euler): this;
    setFromMatrixPosition(m: Matrix4): this;
    dot(v: Vector3): number;
    crossVectors(a: Vector3, b: Vector3): this;
    project(camera: Camera): this;
    [key: string]: Any;
  }
  export class Vector4 {
    constructor(x?: number, y?: number, z?: number, w?: number);
    [key: string]: Any;
  }
  export class Box3 {
    constructor();
    min: Vector3;
    max: Vector3;
    setFromObject(o: Object3D): this;
    getCenter(v: Vector3): Vector3;
    getSize(v: Vector3): Vector3;
    [key: string]: Any;
  }
  export class Euler {
    constructor(x?: number, y?: number, z?: number, order?: string);
    x: number;
    y: number;
    z: number;
    order: string;
    set(x: number, y: number, z: number, order?: string): this;
    [key: string]: Any;
  }
  export class Quaternion {
    constructor(x?: number, y?: number, z?: number, w?: number);
    setFromEuler(e: Euler): this;
    setFromAxisAngle(axis: Vector3, angle: number): this;
    [key: string]: Any;
  }
  export class Matrix3 {
    constructor();
    getNormalMatrix(m: Matrix4): this;
    [key: string]: Any;
  }
  export class Matrix4 {
    constructor();
    [key: string]: Any;
  }
  export class Color {
    constructor(r?: Any, g?: number, b?: number);
    r: number;
    g: number;
    b: number;
    set(c: Any): this;
    setHex(hex: number): this;
    setRGB(r: number, g: number, b: number): this;
    setHSL(h: number, s: number, l: number): this;
    copy(c: Color): this;
    clone(): Color;
    lerp(c: Color, a: number): this;
    multiplyScalar(s: number): this;
    getHex(): number;
    getHexString(): string;
    [key: string]: Any;
  }

  export class EventDispatcher {
    [key: string]: Any;
  }
  export class Object3D extends EventDispatcher {
    constructor();
    name: string;
    position: Vector3;
    rotation: Euler;
    scale: Vector3;
    quaternion: Quaternion;
    children: Object3D[];
    parent: Object3D | null;
    visible: boolean;
    castShadow: boolean;
    receiveShadow: boolean;
    frustumCulled: boolean;
    renderOrder: number;
    matrixAutoUpdate: boolean;
    userData: Record<string, Any>;
    add(...objects: Object3D[]): this;
    remove(...objects: Object3D[]): this;
    traverse(cb: (o: Object3D) => void): void;
    updateMatrixWorld(force?: boolean): void;
    lookAt(x: Any, y?: number, z?: number): void;
    [key: string]: Any;
  }
  export class Group extends Object3D {}
  export class Scene extends Object3D {
    background: Any;
    fog: Any;
  }
  export class Mesh extends Object3D {
    constructor(geometry?: Any, material?: Any);
    geometry: Any;
    material: Any;
  }
  export class InstancedMesh extends Mesh {
    constructor(geometry: Any, material: Any, count: number);
    count: number;
    instanceMatrix: Any;
    instanceColor: Any;
    setMatrixAt(i: number, m: Matrix4): void;
    setColorAt(i: number, c: Color): void;
  }
  export class Points extends Object3D {
    constructor(geometry?: Any, material?: Any);
  }
  export class Line extends Object3D {
    constructor(geometry?: Any, material?: Any);
  }
  export class LineSegments extends Line {}
  export class Sprite extends Object3D {
    constructor(material?: Any);
  }
  export class Camera extends Object3D {}
  export class PerspectiveCamera extends Camera {
    constructor(fov?: number, aspect?: number, near?: number, far?: number);
    fov: number;
    aspect: number;
    near: number;
    far: number;
    updateProjectionMatrix(): void;
  }
  export class OrthographicCamera extends Camera {
    constructor(left?: number, right?: number, top?: number, bottom?: number, near?: number, far?: number);
    updateProjectionMatrix(): void;
  }
  export class Light extends Object3D {
    constructor(color?: Any, intensity?: number, ...rest: Any[]);
    intensity: number;
    color: Color;
  }
  export class AmbientLight extends Light {}
  export class HemisphereLight extends Light {}
  export class DirectionalLight extends Light {
    target: Object3D;
    shadow: Any;
  }
  export class PointLight extends Light {
    distance: number;
  }
  export class Fog {
    constructor(color: Any, near?: number, far?: number);
    [key: string]: Any;
  }

  export class BufferGeometry extends EventDispatcher {
    constructor();
    setAttribute(name: string, attr: Any): this;
    getAttribute(name: string): Any;
    setIndex(index: Any): this;
    computeVertexNormals(): void;
    computeBoundingSphere(): void;
    computeBoundingBox(): void;
    translate(x: number, y: number, z: number): this;
    rotateX(a: number): this;
    rotateY(a: number): this;
    rotateZ(a: number): this;
    scale(x: number, y: number, z: number): this;
    dispose(): void;
  }
  export class BufferAttribute {
    constructor(array: ArrayLike<number>, itemSize: number, normalized?: boolean);
    [key: string]: Any;
  }
  export class Float32BufferAttribute extends BufferAttribute {}
  export class InstancedBufferAttribute extends BufferAttribute {}
  export class BoxGeometry extends BufferGeometry {
    constructor(w?: number, h?: number, d?: number, ws?: number, hs?: number, ds?: number);
  }
  export class SphereGeometry extends BufferGeometry {
    constructor(r?: number, ws?: number, hs?: number, ...rest: number[]);
  }
  export class CylinderGeometry extends BufferGeometry {
    constructor(rt?: number, rb?: number, h?: number, rs?: number, hs?: number, open?: boolean, ...rest: number[]);
  }
  export class ConeGeometry extends BufferGeometry {
    constructor(r?: number, h?: number, rs?: number, hs?: number, open?: boolean);
  }
  export class PlaneGeometry extends BufferGeometry {
    constructor(w?: number, h?: number, ws?: number, hs?: number);
  }
  export class TorusGeometry extends BufferGeometry {
    constructor(r?: number, tube?: number, rs?: number, ts?: number, arc?: number);
  }
  export class IcosahedronGeometry extends BufferGeometry {
    constructor(r?: number, detail?: number);
  }
  export class OctahedronGeometry extends BufferGeometry {
    constructor(r?: number, detail?: number);
  }
  export class TetrahedronGeometry extends BufferGeometry {
    constructor(r?: number, detail?: number);
  }
  export class RingGeometry extends BufferGeometry {
    constructor(inner?: number, outer?: number, segs?: number);
  }
  export class CapsuleGeometry extends BufferGeometry {
    constructor(r?: number, length?: number, capSegs?: number, radialSegs?: number);
  }

  export class Material extends EventDispatcher {
    constructor(params?: Any);
    transparent: boolean;
    opacity: number;
    depthWrite: boolean;
    depthTest: boolean;
    side: number;
    needsUpdate: boolean;
    dispose(): void;
  }
  export class MeshStandardMaterial extends Material {
    color: Color;
    emissive: Color;
    emissiveIntensity: number;
    roughness: number;
    metalness: number;
    map: Any;
  }
  export class MeshBasicMaterial extends Material {
    color: Color;
    map: Any;
  }
  export class MeshLambertMaterial extends Material {
    color: Color;
    emissive: Color;
  }
  export class ShaderMaterial extends Material {
    uniforms: Record<string, { value: Any }>;
  }
  export class SpriteMaterial extends Material {
    color: Color;
    map: Any;
    rotation: number;
  }
  export class LineBasicMaterial extends Material {
    color: Color;
  }
  export class PointsMaterial extends Material {
    color: Color;
    size: number;
  }

  export class Texture extends EventDispatcher {
    constructor(...args: Any[]);
    wrapS: number;
    wrapT: number;
    repeat: Vector2;
    colorSpace: string;
    anisotropy: number;
    needsUpdate: boolean;
    dispose(): void;
  }
  export class CanvasTexture extends Texture {}

  export class WebGLRenderTarget extends EventDispatcher {
    constructor(w: number, h: number, opts?: Any);
    dispose(): void;
  }
  export class WebGLRenderer {
    constructor(params?: Any);
    domElement: HTMLCanvasElement;
    shadowMap: { enabled: boolean; type: number; autoUpdate: boolean; needsUpdate: boolean };
    info: Any;
    autoClear: boolean;
    outputColorSpace: string;
    toneMapping: number;
    toneMappingExposure: number;
    setPixelRatio(r: number): void;
    setSize(w: number, h: number, updateStyle?: boolean): void;
    setClearColor(c: Any, a?: number): void;
    render(scene: Object3D, camera: Camera): void;
    clear(color?: boolean, depth?: boolean, stencil?: boolean): void;
    clearDepth(): void;
    setRenderTarget(t: WebGLRenderTarget | null): void;
    compile(scene: Object3D, camera: Camera): void;
    dispose(): void;
    forceContextLoss(): void;
    getContext(): WebGLRenderingContext;
    [key: string]: Any;
  }

  export const MathUtils: {
    clamp(v: number, a: number, b: number): number;
    lerp(a: number, b: number, t: number): number;
    degToRad(d: number): number;
    radToDeg(r: number): number;
    [key: string]: Any;
  };

  export const SRGBColorSpace: string;
  export const PCFSoftShadowMap: number;
  export const RepeatWrapping: number;
  export const ClampToEdgeWrapping: number;
  export const AdditiveBlending: number;
  export const NormalBlending: number;
  export const DoubleSide: number;
  export const BackSide: number;
  export const FrontSide: number;
  export const ACESFilmicToneMapping: number;
  export const NoToneMapping: number;
  export const LinearFilter: number;
  export const NearestFilter: number;
  export const LinearMipmapLinearFilter: number;
  export const DynamicDrawUsage: number;
}
