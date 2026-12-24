"""A tiny offline "app" used by the starter suite, so you can try SwapTest without a key."""


def reads_context(question, context):
    """Return the sentence of the context that shares the most words with the question."""
    words = set(question.lower().replace("?", "").split())
    sentences = [s.strip() for s in context.split(". ") if s.strip()]
    return max(sentences, key=lambda s: len(words & set(s.lower().split())))
