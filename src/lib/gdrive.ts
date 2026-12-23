/* روابط ملفّات Google Drive التي أضافها أصحابها برابطها. الرفع من المنصّة صار
   من الجهاز مباشرة (room-file-client)، بلا ربط حساب Google. */
export const drivePreviewUrl = (id: string) => `https://drive.google.com/file/d/${id}/preview`;
export const driveDownloadUrl = (id: string) => `https://drive.google.com/uc?export=download&id=${id}`;
