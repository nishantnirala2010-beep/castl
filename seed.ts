import { db } from './src/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

const samplePosts = [
  {
    authorId: 'system',
    authorName: 'Aryan Sharma',
    authorPhoto: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Aryan',
    type: 'article',
    title: 'New Metro Line 3 Construction Update: BKC Section',
    content: 'Work is progressing fast at the BKC metro station. Authorities say the line will be operational by end of year. Here is a ground report of the ongoing work.',
    city: 'Mumbai',
    timestamp: serverTimestamp(),
    isVerified: true,
    confirmations: 342,
    disputes: 12,
    biasedCount: 2,
    misinformationCount: 0,
    mediaUrl: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&q=80&w=1000'
  },
  {
    authorId: 'system',
    authorName: 'Priya Verma',
    authorPhoto: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Priya',
    type: 'shorts',
    title: 'Rain in Delhi! 🌧️',
    content: 'Connaught Place is already flooding. Watch out if you are commuting tonight!',
    city: 'Delhi',
    timestamp: serverTimestamp(),
    isVerified: true,
    confirmations: 890,
    disputes: 5,
    mediaUrl: 'https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&q=80&w=1000'
  }
];

export async function seedData() {
  console.log('Seeding initial data...');
  for (const post of samplePosts) {
    try {
      await addDoc(collection(db, 'posts'), post);
    } catch (e) {
      console.error('Error seeding data:', e);
    }
  }
  console.log('Done seeding.');
}
