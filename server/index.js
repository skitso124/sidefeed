const express = require('express')
const multer = require('multer')
const sharp = require('sharp')
const path = require('path')
const fs = require('fs')

const UPLOAD_DIR = path.join(__dirname, '../public/uploads')
const THUMB_DIR = path.join(UPLOAD_DIR, 'thumbnails')

fs.mkdirSync(UPLOAD_DIR, { recursive: true })
fs.mkdirSync(THUMB_DIR, { recursive: true })

const storage = multer.memoryStorage()
const upload = multer({ storage })
const app = express()
const port = process.env.PORT || 5000

app.use(require('cors')())
app.use('/uploads', express.static(UPLOAD_DIR))

app.post('/api/upload', upload.array('files'), async (req, res) => {
  try {
    const files = req.files || []
    const response = []

    await Promise.all(files.map(async (file) => {
      const isImage = file.mimetype.startsWith('image/')
      const baseName = `${Date.now()}-${Math.round(Math.random() * 1e9)}`
      const mainName = isImage ? `${baseName}.jpg` : `${baseName}${path.extname(file.originalname).toLowerCase()}`
      const mainPath = path.join(UPLOAD_DIR, mainName)
      const item = {
        type: isImage ? 'image' : 'video',
        url: `/uploads/${mainName}`
      }

      if (isImage) {
        const thumbName = `${baseName}-thumb.jpg`
        const thumbPath = path.join(THUMB_DIR, thumbName)

        await sharp(file.buffer)
          .rotate()
          .resize({ width: 1080, withoutEnlargement: true })
          .jpeg({ quality: 80, mozjpeg: true })
          .toFile(mainPath)

        await sharp(file.buffer)
          .rotate()
          .resize({ width: 320, height: 320, fit: 'cover' })
          .jpeg({ quality: 70, mozjpeg: true })
          .toFile(thumbPath)

        item.thumbUrl = `/uploads/thumbnails/${thumbName}`
      } else {
        await fs.promises.writeFile(mainPath, file.buffer)
      }

      response.push(item)
    }))

    res.json({ files: response })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to process upload' })
  }
})

app.listen(port, () => {
  console.log(`Upload server listening on http://localhost:${port}`)
})