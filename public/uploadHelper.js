async function uploadDoc(docType, file) {
    const reader = new FileReader();
    return new Promise((resolve, reject) => {
        reader.onload = async () => {
            const base64 = reader.result;
            const ext = file.name.split('.').pop();
            try {
                const res = await API('student?action=upload-doc', {
                    method: 'POST',
                    body: { docType, fileBase64: base64, ext }
                });
                resolve(res.path);
            } catch (e) { reject(e); }
        };
        reader.readAsDataURL(file);
    });
}
