// Invented: takes more and more memory, outside the part that Node limits.
// It stops at 1.5 GB by itself, as a safety net.
const taken: Buffer[] = [];
while (taken.length < 75) taken.push(Buffer.alloc(20_000_000, 1));
console.log(taken.length);
