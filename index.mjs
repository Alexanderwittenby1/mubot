import fs from 'node:fs';
import { Ytdl } from '@distube/ytdl-core';
import os from 'node:os';
const yt = new Ytdl();
import path from 'node:path';

const homedir = os.homedir
const downloadDirectory = path.join(homedir, 'Downloads')

const url = 'https://www.youtube.com/watch?v=qPCCc1vPFFo';

const info = await yt.getInfo(url);
yt.download('https://www.youtube.com/watch?v=qPCCc1vPFFo',{quality: "highestaudio"})
  .pipe(fs.createWriteStream(info.videoDetails.title));


console.log('Titel:', info.videoDetails.title);
console.log('Kanal:', info.videoDetails.author.name);
console.log('Beskrivning:', info.videoDetails.description);
console.log('Längd:', info.videoDetails.lengthSeconds);
console.log('Visningar:', info.videoDetails.viewCount);
console.log('Thumbnail:', info.videoDetails.thumbnails[0].url);
