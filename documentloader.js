import {readFile} from 'node:fs/promises';

export async function loadDocument(filePath) {
    try {
        const data = await readFile(filePath, 'utf8');
        return data;

    }
    catch (error) {
        console.error(`Error loading document from ${filePath}:`, error);
        throw error;
    }

}
