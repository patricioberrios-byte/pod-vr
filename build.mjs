// node build.mjs [folder with data.js, pod.glb, sfx.mp3]
// Encrypts any private file found in that folder with key.pub.json (only the server can open them), then lists every file with its checksum.
import fs from 'fs'; import path from 'path'; import { createHash, webcrypto as c } from 'crypto';
const root = path.dirname(new URL(import.meta.url).pathname), dir = process.argv[2], pub = await c.subtle.importKey('jwk', JSON.parse(fs.readFileSync(root + '/key.pub.json')), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
const seal = async b => { const raw = c.getRandomValues(new Uint8Array(32)), iv = c.getRandomValues(new Uint8Array(12)), k = await c.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']); return Buffer.concat([Buffer.from(await c.subtle.encrypt('RSA-OAEP', pub, raw)), iv, Buffer.from(await c.subtle.encrypt({ name: 'AES-GCM', iv }, k, b))]); };
if (dir) for (const [f, o] of [['data.js', 'data.bin'], ['pod.glb', 'pod.bin'], ['sfx.mp3', 'sfx.bin']]) if (fs.existsSync(path.join(dir, f))) fs.writeFileSync(path.join(root, o), await seal(fs.readFileSync(path.join(dir, f))));
const names = ['boot.js', 'three.min.js', 'GLTFLoader.js', 'OrbitControls.js', 'edit.html', 'view.html', 'mood.js', 'stage-edit.js', 'stage-vr.js', 'sound.js', 'app.js', 'vr.js', 'data.bin', 'pod.bin', 'sfx.bin', 'sfx.json'];
fs.writeFileSync(root + '/manifest.json', JSON.stringify({ files: Object.fromEntries(names.map(n => [n, createHash('sha256').update(fs.readFileSync(path.join(root, n))).digest('hex')])) }, null, 1) + '\n');
