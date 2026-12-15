export const XP_PER_SESSION = 10;

export const LEVELS = [
    { level: 1, name: "Newcomer", minXP: 0 },
    { level: 2, name: "Contributor", minXP: 50 },
    { level: 3, name: "Knowledge Sharer", minXP: 150 },
    { level: 4, name: "Mentor", minXP: 300 },
    { level: 5, name: "Expert Mentor", minXP: 500 },
    { level: 6, name: "Community Champion", minXP: 750 },
    { level: 7, name: "Grandmaster", minXP: 1000 }
];

export const BADGES = [
    { badgeKey: "FIRST_IMPACT", name: "First Impact", requiredSessions: 1 },
    { badgeKey: "HELPING_HAND", name: "Helping Hand", requiredSessions: 5 },
    { badgeKey: "KNOWLEDGE_SHARER", name: "Knowledge Sharer", requiredSessions: 10 },
    { badgeKey: "PEER_MENTOR", name: "Peer Mentor", requiredSessions: 25 },
    { badgeKey: "CAMPUS_HERO", name: "Campus Hero", requiredSessions: 50 },
    { badgeKey: "THE_LEGEND", name: "The Legend", requiredSessions: 100 }
];
