// Finds a face and turns it into 128 numbers that can be compared. It all runs in this browser, with the files in
// public/face, so no photo is sent to another company.
const CAMERA_SIZE = 224; // enough for one face close to the camera, and fast
const PHOTO_SIZE = 416; // also finds small faces in an uploaded photo
let loading;
export function loadFaceReader() {
  loading ??= (async () => {
    const api = await import('@vladmandic/face-api');
    const nets = [api.nets.tinyFaceDetector, api.nets.faceLandmark68Net, api.nets.faceRecognitionNet];
    const loaded = Promise.all(nets.map(net => net.loadFromUri('/face')));
    loaded.catch(() => {}); // reported by the await below
    const useProcessor = async () => { await api.tf.setBackend('cpu'); await api.tf.ready(); };
    if (!(await api.tf.setBackend('webgl').catch(() => false))) await useProcessor();
    await loaded;
    // The graphics chip is faster, but on some phones it cannot run this. A trial on an empty picture finds out.
    try {
      const empty = document.createElement('canvas');
      empty.width = empty.height = 160;
      empty.getContext('2d').fillRect(0, 0, 160, 160);
      for (const net of nets) api.tf.dispose(await net.forward(empty, CAMERA_SIZE));
    } catch (error) {
      console.warn('Face reader uses the processor:', error.message);
      await useProcessor();
    }
    return api;
  })().catch(error => {
    console.error('Face reader failed:', error);
    loading = null;
    throw new Error('The face reader did not load. Check your internet and try again.');
  });
  return loading;
}

export async function findFaces(canvas, inputSize = CAMERA_SIZE) {
  const api = await loadFaceReader();
  const found = await api.detectAllFaces(canvas, new api.TinyFaceDetectorOptions({ inputSize, scoreThreshold: 0.5 })).withFaceLandmarks().withFaceDescriptors();
  return found.map(f => ({ face: Array.from(f.descriptor), size: f.detection.box.width / canvas.width }));
}

export function drawToCanvas(source, width, height, longest) {
  const scale = Math.min(1, longest / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// The one face in a photo the office uploads for a technician.
export async function faceFromFile(file) {
  const picture = await createImageBitmap(file).catch(() => { throw new Error('This photo could not be opened. Use a JPG or PNG photo.'); });
  const faces = await findFaces(drawToCanvas(picture, picture.width, picture.height, 1000), PHOTO_SIZE);
  if (!faces.length) throw new Error('No face was found. Use a clear photo taken from the front.');
  if (faces.length > 1) throw new Error('More than one face was found. Use a photo of only this technician.');
  return faces[0].face;
}
