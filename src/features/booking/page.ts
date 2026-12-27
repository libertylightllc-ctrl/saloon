/**
 * Sent with everything a customer books, so the server knows which answers this page has words for. A page opened before
 * Release 7 C-1 does not send it: it gets an answer it already knows ("Online booking is not available at this salon
 * right now") in place of please_call and policy_required.
 */
export const PAGE = 240;
