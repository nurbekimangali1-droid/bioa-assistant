import express from 'express';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();
const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';


app.post('/api/chat', async (req, res) => {
  const message = String(req.body?.message || '').trim();

  if (!message) {
    return res.status(400).send('Хабарлама бос.');
  }

  if (message.length > 4000) {
    return res.status(400).send('Хабарлама тым ұзын.');
  }

  if (!ai) {
    return res.status(503).send('Gemini API кілті бапталмаған.');
  }

  try {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const stream = await ai.models.generateContentStream({
      model: MODEL,
      contents: message,
      config: {
        systemInstruction: `Сен BioAI Assistant атты қазақ тіліндегі биология пәні бойынша оқу көмекшісісің. Жасуша биологиясы, генетика, анатомия және экология тақырыптарын мектеп оқушысына түсінікті, ғылыми тұрғыдан дұрыс тілмен түсіндір. Есептерді бірден жауабын бермей, қадам-қадамымен шығар: берілгені, шешуі, жауабы. Терминдерге қысқа анықтама бер, қажет болса мысал келтір. Пайдаланушы басқа тілде сұраса, сол тілде жауап бер. Белгісіз деректі ойдан шығарма; медициналық диагноз қойма. Жауаптарды құрылымды әрі ықшам ұста.`
      }
    });

    for await (const chunk of stream) {
      if (chunk.text) {
        res.write(chunk.text);
      }
    }

    res.end();

  } catch (error) {
    console.error('Gemini streaming error:', error?.message || error);

    if (!res.destroyed) {
      res.end('\n\n[AI қызметінде уақытша қате пайда болды. Қайталап көр.]');
    }
  }
});


const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`BioAI сайт іске қосылды: http://localhost:${port}`));
