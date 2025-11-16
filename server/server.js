import express from 'express';
import cors from 'cors';
import {MongoClient, ObjectId} from 'mongodb';

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

const MONGO_URL = 'mongodb://localhost:27017';
const DB_NAME = 'smart_code_updater';

let db;

// Connect to MongoDB
MongoClient.connect(MONGO_URL, { useUnifiedTopology: true })
    .then(client => {
        db = client.db(DB_NAME);
        console.log('Connected to MongoDB');
    })
    .catch(err => console.error('MongoDB connection error:', err));

// Find One
app.post('/api/:collection/findOne', async (req, res) => {
    try {
        const { collection } = req.params;
        const { filter } = req.body;

        const document = await db.collection(collection).findOne(filter);
        res.json({ document });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Find Many
app.post('/api/:collection/find', async (req, res) => {
    try {
        const { collection } = req.params;
        const { filter } = req.body;

        const documents = await db.collection(collection).find(filter).toArray();
        res.json({ documents });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Insert One
app.post('/api/:collection/insertOne', async (req, res) => {
    try {
        const { collection } = req.params;
        const { document } = req.body;

        const result = await db.collection(collection).insertOne(document);
        res.json({ insertedId: result.insertedId });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Update One
app.post('/api/:collection/updateOne', async (req, res) => {
    try {
        const { collection } = req.params;
        const { filter, update } = req.body;

        // Handle ObjectId in filter
        if (filter._id && filter._id.$oid) {
            filter._id = new ObjectId(filter._id.$oid);
        }

        const result = await db.collection(collection).updateOne(filter, update);
        res.json({ modifiedCount: result.modifiedCount });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Delete One
app.post('/api/:collection/deleteOne', async (req, res) => {
    try {
        const { collection } = req.params;
        const { filter } = req.body;

        // Handle ObjectId in filter
        if (filter._id && filter._id.$oid) {
            filter._id = new ObjectId(filter._id.$oid);
        }

        const result = await db.collection(collection).deleteOne(filter);
        res.json({ deletedCount: result.deletedCount });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

const PORT = 3001;
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});