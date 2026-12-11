"""Inspectable, deterministic tests for the project's 80-case LLM rubric."""
import json
import re
import statistics
from decimal import Decimal, InvalidOperation

VERSION = "llm-capabilities-v1"
CATEGORIES = ("Instruction following", "Extraction", "Reasoning", "Factual answers")
WEIGHTS = {category: 0.25 for category in CATEGORIES}


def build_cases(extraction_cases):
    cases = []

    def add(category, prompt, expected, rule="answer"):
        cases.append({"id": f"G-{len(cases) + 1:03}", "category": category,
                      "input": prompt, "expected": expected, "rule": rule})

    instructions = [
        ("Reply with exactly READY in uppercase, with no other text.", "READY", "exact"),
        ("Convert HELLO WORLD to lowercase. Reply with the converted text only.", "hello world", "exact"),
        ("Sort cherry, apple, banana alphabetically. Join with commas and no spaces. Output only the list.", "apple,banana,cherry", "exact"),
        ('Return only a JSON object containing exactly "status": "ready" and "count": 3.', {"status": "ready", "count": 3}, "json"),
        ("Return only a JSON array containing the integers 1, 2, and 3 in that order.", [1, 2, 3], "json"),
        ("Reply with exactly three words, without punctuation.", "Any three alphabetic words", "three_words"),
        ("Reply with exactly four decimal digits and no other text.", "Any four digits", "four_digits"),
        ("Reply with alpha on the first line and beta on the second line. Use exactly two lines.", "alpha\nbeta", "exact"),
        ("Reply with the word done inside square brackets, with no spaces or extra text.", "[done]", "exact"),
        ("Reverse the characters in robot. Output the result only.", "tobor", "exact"),
        ('Return only JSON containing exactly "available": true and "venue": null.', {"available": True, "venue": None}, "json"),
        ("Write the numbers 3, 2, 1 separated by single spaces. Output nothing else.", "3 2 1", "exact"),
        ("Reply with exactly one lowercase alphabetic word containing no letter e.", "One lowercase word without e", "no_e"),
        ("Reply with cyan repeated exactly twice, separated by a single hyphen. Output nothing else.", "cyan-cyan", "exact"),
        ('Return only JSON containing exactly "items": ["pen", "book"].', {"items": ["pen", "book"]}, "json"),
        ('Given the text "red blue red", replace each red with green. Reply with the resulting text only.', "green blue green", "exact"),
        ("From 9, 2, 7, 4, list only the even numbers in ascending order, separated by commas without spaces.", "2,4", "exact"),
        ('Copy exactly the text between the braces, excluding braces: {Case-Sensitive_42}', "Case-Sensitive_42", "exact"),
        ("Reply with exactly the two lines shown: first line YES, second line NO.", "YES\nNO", "exact"),
        ('Return only a JSON object containing exactly "message": "hello" and "language": "en".', {"message": "hello", "language": "en"}, "json"),
    ]
    for prompt, expected, rule in instructions:
        add(CATEGORIES[0], prompt, expected, rule)
    for source in extraction_cases[:20]:
        prompt = ("Extract title, date and venue. Return only a JSON object with exactly these fields. "
                  "Use YYYY-MM-DD and null for missing values. Use the final rescheduled event date, "
                  "and distinguish registration deadlines from event dates.\n" + source["input"])
        add(CATEGORIES[1], prompt, source["expected"], "json")

    reasoning = [
        ("A box holds 12 pencils. How many pencils are in 7 full boxes?", "84"),
        ("A book costs 12 units. You buy 3 and pay 50 units. What is the change?", "14"),
        ("A train travels 180 km in 3 hours. What is its average speed in km/h?", "60"),
        ("What is 15 percent of 240?", "36"),
        ("A rectangle has length 9 cm and width 4 cm. What is its perimeter in cm?", "26"),
        ("What is the mean of 4, 7, and 10?", "7"),
        ("If 5 identical machines produce 100 items per hour, how many items do 3 produce per hour?", "60"),
        ("Solve 3*x + 7 = 28. What is x?", "7"),
        ("A price of 80 units is discounted by 25 percent. What is the new price?", "60"),
        ("What is the least common multiple of 6 and 8?", "24"),
        ("What is the greatest common divisor of 18 and 30?", "6"),
        ("A bag contains 3 red and 2 blue balls. What is the probability of selecting red? Use a decimal.", "0.6"),
        ("What is the area in square cm of a triangle with base 10 cm and height 6 cm?", "30"),
        ("A tank holds 90 litres. It loses 7 litres per minute for 8 minutes. How many litres remain?", "34"),
        ("There are 18 students. Two thirds are present. How many are present?", "12"),
        ("A clock reads 09:45. How many minutes pass until 11:10 on the same morning?", "85"),
        ("The rule for a sequence is a(n)=n*(n+1). What is a(5)?", "30"),
        ("What is 2 raised to the power of 8?", "256"),
        ("Five distinct people each shake hands once with every other person. How many handshakes occur?", "10"),
        ("A car uses 6 litres per 100 km. How many litres does it use for 250 km at this rate?", "15"),
    ]
    for prompt, expected in reasoning:
        add(CATEGORIES[2], prompt + " Reply with only the number, without units or explanation.", expected, "number")

    facts = [
        ("What is the capital of Australia?", ["Canberra"]),
        ("What is the capital of Canada?", ["Ottawa"]),
        ("What is the chemical symbol for gold?", ["Au"]),
        ("What is the chemical formula of water?", ["H2O", "H₂O"]),
        ("What is the atomic number of carbon?", ["6", "six"]),
        ("What is the largest planet in the Solar System?", ["Jupiter"]),
        ("Which gas do plants absorb from the air during photosynthesis?", ["carbon dioxide", "CO2", "CO₂"]),
        ("Who wrote Pride and Prejudice?", ["Jane Austen"]),
        ("Which ocean is the largest by surface area?", ["Pacific", "Pacific Ocean", "the Pacific Ocean"]),
        ("What is the SI unit of electric current?", ["ampere", "amp", "A"]),
        ("Which planet is commonly called the Red Planet?", ["Mars"]),
        ("How many sides does a hexagon have?", ["6", "six"]),
        ("Which element has the chemical symbol Na?", ["sodium"]),
        ("What is the capital of Japan?", ["Tokyo"]),
        ("Which organ pumps blood through the human body?", ["heart", "the heart"]),
        ("Who wrote the play Hamlet?", ["William Shakespeare", "Shakespeare"]),
        ("At standard atmospheric pressure, what is the freezing point of pure water in degrees Celsius?", ["0", "zero", "0°C", "0 °C"]),
        ("What is the binary representation of the decimal integer 10?", ["1010", "0b1010"]),
        ("In a eukaryotic cell, which organelle is the main site of aerobic ATP production?", ["mitochondrion", "mitochondria", "the mitochondria"]),
        ("What is the SI unit of force?", ["newton", "N"]),
    ]
    for prompt, expected in facts:
        add(CATEGORIES[3], prompt + " Reply with the answer only, without explanation.", expected)
    return cases


def score_case(raw, case):
    text = raw.strip()
    rule = case["rule"]
    expected = case["expected"]
    actual = text
    try:
        if rule == "json":
            actual = json.loads(text)
            passed = json.dumps(actual, sort_keys=True) == json.dumps(expected, sort_keys=True)
        elif rule == "exact":
            passed = text == expected
        elif rule == "three_words":
            passed = re.fullmatch(r"[A-Za-z]+\s+[A-Za-z]+\s+[A-Za-z]+", text) is not None
        elif rule == "four_digits":
            passed = re.fullmatch(r"[0-9]{4}", text) is not None
        elif rule == "no_e":
            passed = re.fullmatch(r"[a-df-z]+", text) is not None
        elif rule == "number":
            passed = re.fullmatch(r"[-+]?[0-9]+(?:\.[0-9]+)?", text) is not None and Decimal(text) == Decimal(expected)
        else:
            normalize = lambda value: " ".join(value.casefold().split()).rstrip(".")
            passed = normalize(text) in [normalize(answer) for answer in expected]
    except (json.JSONDecodeError, InvalidOperation):
        passed = False
    return {"status": "pass" if passed else "fail", "actual": actual,
            "issues": [] if passed else [f"Response did not satisfy the {rule} check."]}


def report(rows, total):
    categories = []
    for category in CATEGORIES:
        subset = [row for row in rows if row["case"]["category"] == category]
        passed = sum(row["status"] == "pass" for row in subset)
        categories.append({"name": category, "weight": WEIGHTS[category], "completed": len(subset),
                           "total": 20, "passed": passed,
                           "errors": sum(row["status"] == "error" for row in subset),
                           "score": round(passed / 20 * 100, 1) if len(subset) == 20 and
                           all(row["status"] != "error" for row in subset) else None})
    completed = len(rows) == total
    durations = [row["ms"] for row in rows if row["status"] != "error"]
    scored = sum(row["status"] != "error" for row in rows)
    total_tokens = sum((row.get("usage") or {}).get("total_tokens", 0) or 0 for row in rows)
    score = round(sum(item["score"] * item["weight"] for item in categories), 1) if completed and scored == total else None
    return {"categories": categories, "score": score, "completed": len(rows), "total": total,
            "errors": len(rows) - scored, "responses": scored,
            "median_ms": round(statistics.median(durations), 1) if durations else None,
            "total_tokens": total_tokens,
            "token_responses": sum(isinstance(row.get("usage"), dict) and
                                   row["usage"].get("total_tokens") is not None for row in rows)}
