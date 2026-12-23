// The single rule for what the public can see.
// Queries using it must alias properties as p and the owner as u.
export const PUBLIC_LISTING = `
    p.status = 'approved'
    AND p.availability = 'available'
    AND u.role = 'owner'
    AND u.status = 'active'`;
