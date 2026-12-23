"""Two tiny offline bots, so you can try SwapTest without any API key."""

import re


def reads_context(question, context):
    """Answers with the context sentence that shares most words with the question."""
    words = set(re.findall(r"\w+", question.lower()))
    sentences = re.split(r"(?<=\.)\s+", context)
    return max(sentences, key=lambda s: len(words & set(re.findall(r"\w+", s.lower()))))


def answers_from_memory(question, context):
    """Ignores the context, like a model relying on what it already 'knows'."""
    memory = {
        "deadline": "The application deadline is 15 March.",
        "fee": "The registration fee is 500 rupees.",
        "language": "You prefer C++.",
    }
    for word, answer in memory.items():
        if word in question.lower():
            return answer
    return "I do not know."
