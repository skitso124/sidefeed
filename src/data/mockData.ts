import type { User, ChatMessage, FeedPost, SideNote } from '../types'

export const currentUser: User = { id: '1', name: 'Shi', username: 'shi', email: 'shi@sidefeed.app', role: 'owner', status: 'Online' }

export const allUsers: User[] = [
  currentUser,
  { id: '2', name: 'Mike', username: 'mike', email: 'mike@sidefeed.app', role: 'member', status: 'Online' },
  { id: '3', name: 'Sarah', username: 'sarah', email: 'sarah@sidefeed.app', role: 'member', status: 'Away' },
  { id: '4', name: 'John', username: 'john', email: 'john@sidefeed.app', role: 'member', status: 'Online' },
  { id: '5', name: 'Ashley', username: 'ashley', email: 'ashley@sidefeed.app', role: 'member', status: 'Away' }
]

export const initialGroups = [
  {
    id: 'g1',
    name: 'Weekend Crew',
    description: 'Private planning space for trips, activities, and group moments.',
    image: '/sidefeed-logo.png',
    ownerId: '1',
    memberIds: ['1', '2', '3', '4', '5'],
    adminIds: ['1', '2'],
    inviteCode: 'WEEKEND-G1',
    createdAt: new Date().toISOString(),
    settings: {
      allowDirectJoin: false,
      requireAdminApproval: true
    }
  },
  {
    id: 'g2',
    name: 'Project Sparks',
    description: 'Ideas, prototypes, and quick collaboration notes.',
    image: '',
    ownerId: '1',
    memberIds: ['1', '3', '4'],
    adminIds: ['1'],
    inviteCode: 'SPARK-G2',
    createdAt: new Date().toISOString(),
    settings: {
      allowDirectJoin: true,
      requireAdminApproval: false
    }
  }
]

export const initialMessages: ChatMessage[] = [
  { id: 'm1', groupId: 'g1', author: 'Mike', text: "Who's bringing food Saturday?", time: '9:12 AM' },
  { id: 'm2', groupId: 'g1', author: 'Shi', text: "I'll bring wings.", time: '9:14 AM' },
  { id: 'm3', groupId: 'g1', author: 'Sarah', text: 'Somebody check the Airbnb details.', time: '9:15 AM' },
  { id: 'm4', groupId: 'g1', author: 'John', text: "Don't let this get lost in the chat.", time: '9:16 AM' },
  { id: 'm5', groupId: 'g2', author: 'Shi', text: 'Kickoff call at 7 PM?', time: '8:05 AM' }
]

export const initialPosts: FeedPost[] = [
  {
    id: 'p1',
    groupId: 'g1',
    author: 'Shi',
    time: 'Today',
    title: 'Gym mirror setup',
    body: "Posting this here so it doesn’t get buried in the chat.",
    image: '',
    likes: 4,
    pinned: true,
    comments: [
      { id: 'c1', author: 'Mike', text: 'This is clean. Add the sconce over the mirror.' },
      { id: 'c2', author: 'Sarah', text: 'Way easier to find here than in the group text.' }
    ]
  },
  {
    id: 'p2',
    groupId: 'g1',
    author: 'Sarah',
    time: 'Yesterday',
    title: 'Weekend cookout ideas',
    body: 'Drop food, music, and setup ideas below.',
    image: '',
    likes: 7,
    pinned: false,
    comments: [{ id: 'c3', author: 'John', text: 'I got wings and drinks.' }]
  },
  {
    id: 'p3',
    groupId: 'g2',
    author: 'Shi',
    time: 'Today',
    title: 'Prototype v2 snapshot',
    body: 'Sharing this update for Project Sparks only.',
    image: '',
    likes: 2,
    pinned: false,
    comments: [{ id: 'c4', author: 'Sarah', text: 'Looks promising.' }]
  }
]

export const initialSideNotes: SideNote[] = [
  {
    id: 's1',
    groupId: 'g1',
    title: 'Food Planning',
    createdBy: 'Mike',
    originalMessage: "Who's bringing food Saturday?",
    status: 'Open',
    pinned: false,
    resolved: false,
    comments: [
      { id: 'sc1', author: 'Shi', text: "I'll bring wings." }
    ],
    time: '9:20 AM'
  },
  {
    id: 's2',
    groupId: 'g1',
    title: 'Airbnb Details',
    createdBy: 'Sarah',
    originalMessage: 'Somebody check the Airbnb details.',
    status: 'Open',
    pinned: true,
    resolved: false,
    comments: [],
    time: '9:30 AM'
  },
  {
    id: 's3',
    groupId: 'g2',
    title: 'Launch Checklist',
    createdBy: 'Shi',
    originalMessage: 'List must-have tasks before demo day.',
    status: 'Open',
    pinned: false,
    resolved: false,
    comments: [],
    time: '10:10 AM'
  }
]
