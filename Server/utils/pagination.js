export function parsePagination(query, { defaultLimit, maxLimit }) {
    const page = query.page === undefined ? 1 : Number(query.page);
    const requestedLimit = query.limit === undefined ? defaultLimit : Number(query.limit);
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000 ||
        !Number.isSafeInteger(requestedLimit) || requestedLimit < 1) {
        return null;
    }

    const limit = Math.min(requestedLimit, maxLimit);
    return { page, limit, skip: (page - 1) * limit };
}
