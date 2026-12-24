import { supabase } from './supabase';
import { imageFileError } from './images';

/** Uploads a photo to the public "products" bucket and returns its address. Throws a message for the admin. */
export async function uploadImage(file: File, folder: 'catalog' | 'banners' | 'carousel'): Promise<string> {
  const problem = imageFileError(file);
  if (problem) throw new Error(problem);

  const extension = file.type.split('/')[1].replace('jpeg', 'jpg');
  const path = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const { error } = await supabase.storage.from('products').upload(path, file);
  if (error) {
    console.error('Image upload failed:', error);
    throw new Error(/row-level security|unauthorized|jwt/i.test(error.message)
      ? 'Tu sesión de administrador venció. Cierra sesión, vuelve a entrar con tu contraseña e inténtalo de nuevo.'
      : `No se pudo subir la foto. Revisa tu conexión e inténtalo de nuevo. (${error.message})`);
  }
  return supabase.storage.from('products').getPublicUrl(path).data.publicUrl;
}
