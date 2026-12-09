"""
factcheck_service.py - Business Logic for Fact Checking.
Contains ALL fact-checking logic (moved from factcheck.py as part of 3-layer cleanup).
"""

import json
import re
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

from services.gemini_service import generate_grounded_text, generate_text


def _is_valid_url(url: str) -> bool:
    """P0-2: a source URL is only usable if it is http/https with a host."""
    try:
        parsed = urlparse(str(url).strip())
    except ValueError:
        return False
    return parsed.scheme in ("http", "https") and bool(parsed.netloc) and " " not in str(url).strip()


def _clean_urls(urls) -> list:
    """Drop invalid/duplicate URLs; keep the first valid occurrence."""
    seen = set()
    out = []
    for u in urls or []:
        u = str(u).strip()
        if u and _is_valid_url(u) and u not in seen:
            seen.add(u)
            out.append(u)
    return out


def clean_pacing_tags(text: str) -> str:
    """Remove pacing markup tags for fact-checking while keeping natural text.

    P0-2: strip all 10 tags (not just the first 4) plus their closing tags.
    """
    if not text:
        return ""
    cleaned = re.sub(r"\[/?(pause(\s+[0-9.]+)?|slow|fast|whisper|deep|shock|urgent|solemn|loud)\]", " ", text, flags=re.IGNORECASE)
    cleaned = re.sub(r"\*([^*]+)\*", r"\1", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


SYSTEM_INSTRUCTION_FACTCHECK = (
    "You are a strict, world-class scientific fact-checker for educational and documentary content.\n"
    "Your mission is to rigorously verify every atomic factual statement, statistic, and date against authoritative primary sources.\n\n"
    "DOMAIN-SPECIFIC SOURCE SELECTION RULES:\n"
    "- Space & Physics: NASA, ESA, CERN, NIST, JPL, Nature, Science, Physical Review, university physics/astronomy departments.\n"
    "- Human Body, Medicine & Psychology: PubMed/NIH, WHO, CDC, Mayo Clinic, NHS, The Lancet, NEJM, Nature, APA, university medical schools.\n"
    "- Ocean, Nature & Animals: NOAA, Smithsonian, National Park Service, IUCN, Nature, Science, PNAS, university marine/biology institutes.\n"
    "- Geology & Earth Science: USGS, NOAA, Geological Society, Nature Geoscience, university earth science departments.\n"
    "- History & Archaeology: Smithsonian, British Museum, Library of Congress, UNESCO, Britannica, peer-reviewed historical journals, university (.edu/.ac.uk) pages.\n"
    "- Technology & Engineering: IEEE, ACM, NIST, official engineering documentation, peer-reviewed computing journals.\n"
    "- Universally Acceptable: Peer-reviewed journals with DOI, official .gov, .edu, .ac.uk research pages, Encyclopædia Britannica.\n"
    "- STRICTLY FORBIDDEN: Wikipedia, Reddit, YouTube, social media, personal blogs, content farms, 'fun facts' aggregators, or sensational news lacking primary scientific citations.\n"
    "- PREPRINTS: arXiv / bioRxiv must be treated with caution, flagged as 'PREPRINT', and never taken as definitive consensus confirmation.\n\n"
    "STATISTICAL & NUMERICAL FACT RIGOR:\n"
    "- Examine every number, date, measurement, and proper name with extreme precision.\n"
    "- Wording check: If scientific literature says 'suggests', 'hypothesized', or 'may', it must NOT be claimed as definitively proven. Flag exaggerated certainty as 'CHƯA RÕ'.\n"
    "- Quote & Section: Provide a short exact quote (under 20 words) from the source when confirmed, and cite which section/paragraph to read (`read_this_part`).\n\n"
    "CATEGORIZATION LABELS (EXACTLY ONE):\n"
    "1. 'ĐÃ CHỨNG MINH': Confirmed by scientific consensus, authoritative peer-reviewed study, or official institution (.gov/.edu/top journal) with at least 1-2 reputable source URLs.\n"
    "2. 'CHƯA RÕ': Unproven, widely disputed, exaggerated number, anecdotal, popular myth, or lacking authoritative documentation.\n\n"
    "Output must be strictly valid JSON array format."
)


def _collect_grounded_urls(
    grounding_chunks: List[Dict[str, str]],
    grounding_supports: Optional[List[Dict[str, Any]]] = None,
    claim_text: str = "",
    sentence: str = "",
    allow_all_chunks_fallback: bool = True,
) -> List[str]:
    """Return deduplicated valid URLs from real search grounding_chunks only."""
    if not grounding_chunks:
        return []

    chunk_uris = [c.get("uri", "") for c in grounding_chunks if isinstance(c, dict) and c.get("uri")]
    matched_uris: List[str] = []

    if grounding_supports and (claim_text or sentence):
        claim_words = {
            w.lower()
            for w in re.findall(r"[a-zA-Z0-9]{4,}", f"{claim_text} {sentence}")
        }
        if claim_words:
            for sup in grounding_supports:
                seg_words = {
                    w.lower()
                    for w in re.findall(r"[a-zA-Z0-9]{4,}", str(sup.get("segment_text", "")))
                }
                if len(claim_words & seg_words) >= 2:
                    for idx in sup.get("chunk_indices") or []:
                        if 0 <= idx < len(grounding_chunks):
                            uri = grounding_chunks[idx].get("uri", "")
                            if uri:
                                matched_uris.append(uri)

    if matched_uris:
        return _clean_urls(matched_uris)
    if allow_all_chunks_fallback:
        return _clean_urls(chunk_uris)
    return []


async def _run_grounded_factcheck(prompt: str, system_instruction: str, array_mode: bool = True) -> Dict[str, Any]:
    """Run Gemini with Google Search grounding; never crash on lookup failure (network/quota)."""
    try:
        res = await generate_grounded_text(prompt, system_instruction=system_instruction, temperature=0.2)
        res["lookup_error"] = ""
        return res
    except Exception as e:
        msg = str(e).lower()
        if any(k in msg for k in ("google_search", "search grounding", "unsupported", "not supported", "tool")):
            try:
                raw_text = await generate_text(prompt, system_instruction=system_instruction, temperature=0.2)
                return {
                    "text": raw_text,
                    "grounding_chunks": [],
                    "grounding_supports": [],
                    "web_search_queries": [],
                    "grounded": False,
                    "lookup_error": "",
                }
            except Exception as inner_e:
                e = inner_e
        return {
            "text": "[]" if array_mode else "{}",
            "grounding_chunks": [],
            "grounding_supports": [],
            "web_search_queries": [],
            "grounded": False,
            "lookup_error": str(e),
        }


def _strip_json_fences(raw_res: str, array_mode: bool = True) -> str:
    pattern = r"\[\s*\{.*\}\s*\]" if array_mode else r"\{.*\}"
    match = re.search(pattern, raw_res, re.DOTALL)
    if match:
        return match.group(0)
    json_str = raw_res.strip()
    if json_str.startswith("```json"):
        json_str = json_str[7:]
    if json_str.startswith("```"):
        json_str = json_str[3:]
    if json_str.endswith("```"):
        json_str = json_str[:-3]
    return json_str.strip()


async def extract_and_verify_claims(script: str) -> Dict[str, Any]:
    """
    R4.1 - R4.4: Extract checkable atomic claims from script and verify them.
    Assigns each claim to 'ĐÃ CHỨNG MINH' or 'CHƯA RÕ'.
    """
    clean_text = clean_pacing_tags(script)
    if not clean_text:
        return {"success": True, "claims": [], "grounded": False, "notice": "Kịch bản trống."}

    prompt = (
        f"Analyze this script and extract all factual statements as checkable atomic claims.\n\n"
        f"SCRIPT:\n\"\"\"{clean_text}\"\"\"\n\n"
        f"For each factual statement, check every number, date, and metric against authoritative scientific sources, and produce a JSON object with:\n"
        f"- \"id\": string (e.g. \"claim_1\", \"claim_2\")\n"
        f"- \"text\": string (atomic fact statement in English with precise numbers/claims)\n"
        f"- \"sentence\": string (exact sentence from the script where this statement appears)\n"
        f"- \"label\": exactly either \"ĐÃ CHỨNG MINH\" or \"CHƯA RÕ\"\n"
        f"- \"urls\": list of strings (real, reputable reference URLs matching the domain guidelines: .gov, .edu, pubmed, nature.com, etc. Do NOT use Wikipedia or social media)\n"
        f"- \"evidence\": string (1 concise sentence explaining the scientific evidence or why it is unproven/exaggerated)\n"
        f"- \"quote\": string (short exact quote under 20 words from the source confirming the fact, or empty string if unconfirmed)\n"
        f"- \"read_this_part\": string (guidance on which section/paragraph of the page to read, e.g. 'Abstract / Results', or empty string)\n\n"
        f"Return ONLY the JSON array starting with [ and ending with ]."
    )

    try:
        gen_res = await _run_grounded_factcheck(prompt, system_instruction=SYSTEM_INSTRUCTION_FACTCHECK, array_mode=True)
        lookup_error = gen_res.get("lookup_error") or ""
        if lookup_error:
            return {
                "success": True,
                "grounded": False,
                "grounding_sources": [],
                "notice": (
                    f"Không thể tra cứu nguồn thực tế ({lookup_error}). "
                    "Tất cả nhận định được giữ ở 'CHƯA RÕ' để đảm bảo an toàn."
                ),
                "claims": [],
            }

        raw_res = gen_res["text"]
        grounding_chunks = gen_res.get("grounding_chunks") or []
        grounding_supports = gen_res.get("grounding_supports") or []
        grounded = bool(gen_res.get("grounded")) and len(_clean_urls([c.get("uri", "") for c in grounding_chunks])) > 0

        parsed = json.loads(_strip_json_fences(raw_res, array_mode=True))
        claims = []
        for i, item in enumerate(parsed):
            cid = item.get("id") or f"claim_{i+1}"
            raw_label = str(item.get("label", "")).strip()
            claim_text = str(item.get("text", "")).strip()
            sentence = str(item.get("sentence", "")).strip()
            evidence = str(item.get("evidence", "")).strip()

            real_urls = _collect_grounded_urls(
                grounding_chunks,
                grounding_supports=grounding_supports,
                claim_text=claim_text,
                sentence=sentence,
                allow_all_chunks_fallback=(raw_label == "ĐÃ CHỨNG MINH"),
            ) if grounded else []

            # R4.2 / R4.3: "ĐÃ CHỨNG MINH" is allowed ONLY with >=1 real-search URL.
            if raw_label == "ĐÃ CHỨNG MINH" and grounded and real_urls:
                label = "ĐÃ CHỨNG MINH"
            else:
                label = "CHƯA RÕ"
                if raw_label == "ĐÃ CHỨNG MINH" and not real_urls:
                    suffix = " (Chưa có nguồn tìm kiếm thực tế xác thực.)"
                    if suffix.strip() not in evidence:
                        evidence = f"{evidence}{suffix}".strip()

            claims.append({
                "id": cid,
                "text": claim_text,
                "sentence": sentence,
                "label": label,
                "urls": real_urls,
                "evidence": evidence,
                "quote": str(item.get("quote", "")).strip(),
                "read_this_part": str(item.get("read_this_part", "")).strip(),
            })

        notice = (
            "Kết quả kiểm chứng có đối chiếu Google Search thực tế (Gemini Grounding). Vui lòng mở các liên kết nguồn để kiểm tra trực tiếp."
            if grounded
            else "Cảnh báo: Không có nguồn tìm kiếm thực tế từ Google Search (grounded=False). Mọi nhận định được đặt về 'CHƯA RÕ' để đảm bảo an toàn."
        )

        return {
            "success": True,
            "grounded": grounded,
            "grounding_sources": grounding_chunks if grounded else [],
            "notice": notice,
            "claims": claims,
        }

    except Exception as e:
        raise RuntimeError(f"Lỗi phân tích kiểm chứng: {str(e)}")


SYSTEM_INSTRUCTION_HYPOTHESIS = (
    "You are a careful, rigorous scientific fact-checker specializing in unsolved mysteries, scientific debates, and hypotheses.\n"
    "Your job is NOT to prove the hypothesis, but to report accurately what is verified, what is only proposed, and how strong the evidence is.\n\n"
    "STEP 1 - SEPARATE:\n"
    "- ESTABLISHED FACTS: Direct observations, recorded measurements, dates, or discoveries that are well documented and confirmed.\n"
    "- HYPOTHESES: Explanations that scientists or researchers have proposed to explain the facts.\n\n"
    "STEP 2 - FOR EACH HYPOTHESIS:\n"
    "- Name and who proposed it + year/institution.\n"
    "- Evidence supporting it vs evidence against/criticisms.\n"
    "- Support level: exactly one of ['LEADING', 'COMPETING', 'MINORITY', 'FRINGE'].\n"
    "- Note if it is published in peer-reviewed research or only an opinion/interview.\n\n"
    "STEP 3 - AUTHORITATIVE SOURCES ONLY:\n"
    "- Use: peer-reviewed journals, NASA, ESA, NOAA, USGS, CERN, WHO, NIH, .edu, .ac.uk, Smithsonian, Britannica, and review articles.\n"
    "- Strictly FORBIDDEN: Wikipedia, Reddit, YouTube, social media, blogs, content farms, sensational news.\n"
    "- Preprints must be labeled 'PREPRINT'. Quotes must be exact and under 20 words.\n\n"
    "STEP 4 - SCIENTIFIC CONSENSUS & SAFE WORDING FOR SHORTS:\n"
    "- Consensus: exactly one of ['SOLVED', 'LEADING_THEORY_EXISTS', 'OPEN_DEBATE', 'UNKNOWN'].\n"
    "- Verdict: exactly one of ['SAFE_TO_USE', 'USE_WITH_CAUTION', 'DO_NOT_USE'].\n"
    "- Suggest 2-4 safe wording phrases for video narration, e.g. 'one leading theory suggests', 'still debated among physicists', 'no confirmed evidence exists yet'.\n\n"
    "Output must be strictly valid JSON format."
)


async def extract_and_verify_hypotheses(script: str) -> Dict[str, Any]:
    """
    R4.1 - R4.4: Fact-check an unsolved mystery or hypothesis topic.
    Separates established facts from competing hypotheses and suggests safe wording.
    """
    clean_text = clean_pacing_tags(script)
    if not clean_text:
        return {
            "success": True,
            "mode": "hypothesis",
            "claims": [],
            "established_facts": [],
            "hypotheses": [],
            "scientific_consensus": "UNKNOWN",
            "safe_wording_for_video": [],
            "overall_verdict": "SAFE_TO_USE",
            "summary": "Kịch bản trống.",
        }

    prompt = (
        f"Analyze this script about an unsolved question, mystery, or scientific hypothesis.\n\n"
        f"SCRIPT:\n\"\"\"{clean_text}\"\"\"\n\n"
        f"Break it down into established facts vs proposed hypotheses, verify sources, and return ONLY a valid JSON object matching:\n"
        f"{{\n"
        f"  \"topic\": string,\n"
        f"  \"type\": \"HYPOTHESIS\",\n"
        f"  \"established_facts\": [\n"
        f"    {{\n"
        f"      \"fact\": string,\n"
        f"      \"status\": \"CONFIRMED | UNVERIFIABLE\",\n"
        f"      \"sources\": [\n"
        f"        {{ \"site_name\": string, \"page_title\": string, \"url\": string, \"year\": string, \"source_type\": string, \"quote\": string, \"read_this_part\": string }}\n"
        f"      ]\n"
        f"    }}\n"
        f"  ],\n"
        f"  \"hypotheses\": [\n"
        f"    {{\n"
        f"      \"name\": string,\n"
        f"      \"proposed_by\": string,\n"
        f"      \"year\": string,\n"
        f"      \"support_level\": \"LEADING | COMPETING | MINORITY | FRINGE\",\n"
        f"      \"evidence_for\": string,\n"
        f"      \"evidence_against\": string,\n"
        f"      \"sources\": [\n"
        f"        {{ \"site_name\": string, \"page_title\": string, \"url\": string, \"year\": string, \"source_type\": string, \"quote\": string, \"read_this_part\": string }}\n"
        f"      ]\n"
        f"    }}\n"
        f"  ],\n"
        f"  \"scientific_consensus\": \"SOLVED | LEADING_THEORY_EXISTS | OPEN_DEBATE | UNKNOWN\",\n"
        f"  \"safe_wording_for_video\": [string],\n"
        f"  \"overall_verdict\": \"SAFE_TO_USE | USE_WITH_CAUTION | DO_NOT_USE\",\n"
        f"  \"summary\": string\n"
        f"}}\n"
        f"Return ONLY valid JSON, starting with {{ and ending with }}."
    )

    try:
        gen_res = await _run_grounded_factcheck(prompt, system_instruction=SYSTEM_INSTRUCTION_HYPOTHESIS, array_mode=False)
        lookup_error = gen_res.get("lookup_error") or ""
        if lookup_error:
            return {
                "success": True,
                "mode": "hypothesis",
                "grounded": False,
                "grounding_sources": [],
                "topic": "",
                "type": "HYPOTHESIS",
                "scientific_consensus": "UNKNOWN",
                "safe_wording_for_video": [],
                "overall_verdict": "USE_WITH_CAUTION",
                "summary": "",
                "established_facts": [],
                "hypotheses": [],
                "claims": [],
                "notice": (
                    f"Không thể tra cứu nguồn thực tế ({lookup_error}). "
                    "Tất cả nhận định được giữ ở 'CHƯA RÕ' để đảm bảo an toàn."
                ),
            }

        raw_res = gen_res["text"]
        grounding_chunks = gen_res.get("grounding_chunks") or []
        grounding_supports = gen_res.get("grounding_supports") or []
        grounded = bool(gen_res.get("grounded")) and len(_clean_urls([c.get("uri", "") for c in grounding_chunks])) > 0

        parsed = json.loads(_strip_json_fences(raw_res, array_mode=False))
        established_facts = parsed.get("established_facts") or []
        hypotheses = parsed.get("hypotheses") or []

        # Build backward-compatible claims list for project storage & export
        claims = []
        for i, ef in enumerate(established_facts):
            fact_text = str(ef.get("fact", "")).strip()
            is_confirmed = str(ef.get("status", "")).upper() == "CONFIRMED"
            srcs = ef.get("sources") or []
            real_urls = _collect_grounded_urls(
                grounding_chunks,
                grounding_supports=grounding_supports,
                claim_text=fact_text,
                sentence=fact_text,
                allow_all_chunks_fallback=is_confirmed,
            ) if grounded else []
            label = "ĐÃ CHỨNG MINH" if (is_confirmed and grounded and real_urls) else "CHƯA RÕ"
            claims.append({
                "id": f"fact_{i+1}",
                "text": fact_text,
                "sentence": fact_text,
                "label": label,
                "urls": real_urls,
                "evidence": f"[Sự thật quan sát] {ef.get('status', 'CONFIRMED')}",
                "quote": srcs[0].get("quote", "") if srcs and isinstance(srcs[0], dict) else "",
                "read_this_part": srcs[0].get("read_this_part", "") if srcs and isinstance(srcs[0], dict) else "",
            })

        for j, hyp in enumerate(hypotheses):
            hyp_name = str(hyp.get("name", "")).strip()
            sup = str(hyp.get("support_level", "COMPETING")).upper()
            srcs = hyp.get("sources") or []
            real_urls = _collect_grounded_urls(
                grounding_chunks,
                grounding_supports=grounding_supports,
                claim_text=hyp_name,
                sentence=hyp_name,
                allow_all_chunks_fallback=False,
            ) if grounded else []
            proposer = hyp.get("proposed_by", "Researchers")
            yr = hyp.get("year", "")
            evidence_for = hyp.get("evidence_for", "")
            claims.append({
                "id": f"hypo_{j+1}",
                "text": f"[Giả thuyết: {sup}] {hyp_name} ({proposer} {yr})",
                "sentence": hyp_name,
                "label": "CHƯA RÕ",
                "urls": real_urls,
                "evidence": f"Ủng hộ: {evidence_for}. Bác bỏ: {hyp.get('evidence_against', '')}",
                "quote": srcs[0].get("quote", "") if srcs and isinstance(srcs[0], dict) else "",
                "read_this_part": srcs[0].get("read_this_part", "") if srcs and isinstance(srcs[0], dict) else "",
            })

        return {
            "success": True,
            "mode": "hypothesis",
            "grounded": grounded,
            "grounding_sources": grounding_chunks if grounded else [],
            "topic": parsed.get("topic", ""),
            "type": "HYPOTHESIS",
            "scientific_consensus": parsed.get("scientific_consensus", "OPEN_DEBATE"),
            "safe_wording_for_video": parsed.get("safe_wording_for_video") or [],
            "overall_verdict": parsed.get("overall_verdict", "SAFE_TO_USE"),
            "summary": parsed.get("summary", ""),
            "established_facts": established_facts,
            "hypotheses": hypotheses,
            "claims": claims,
            "notice": (
                "Chế độ phân tích Giả thuyết & Bí ẩn (có đối chiếu Google Search thực tế)."
                if grounded
                else "Chế độ phân tích Giả thuyết & Bí ẩn (chưa có nguồn Google Search thực tế; sự thật chưa được gắn nhãn ĐÃ CHỨNG MINH)."
            ),
        }
    except Exception as e:
        raise RuntimeError(f"Lỗi phân tích giả thuyết: {str(e)}")


async def rewrite_claim_safely(claim_text: str, sentence: str, reason: str = "") -> str:
    """
    R4.6: Rewrite a 'CHƯA RÕ' sentence to be cautious, safe, and accurate.
    """
    prompt = (
        f"You are editing a science YouTube Shorts script to make an unproven or disputed claim safe and scientifically accurate.\n\n"
        f"ORIGINAL SENTENCE: \"{sentence.strip()}\"\n"
        f"UNPROVEN CLAIM: \"{claim_text.strip()}\"\n"
    )
    if reason:
        prompt += f"REASON UNCLEAR: \"{reason.strip()}\"\n"

    prompt += (
        "\nTASK: Rewrite this single sentence in English to soften certainty and ensure scientific accuracy.\n"
        "Use phrases like 'estimates suggest', 'according to researchers', 'some studies indicate', or rephrase carefully.\n"
        "Keep it punchy for narration.\n"
        "Return ONLY the rewritten sentence in plain text, with no quotes or preamble."
    )

    return await generate_text(prompt)


class FactCheckService:
    """Stateless service facade for all fact-checking operations."""

    @staticmethod
    def clean_tags(text: str) -> str:
        return clean_pacing_tags(text)

    @staticmethod
    async def extract_and_verify(script: str) -> Dict[str, Any]:
        return await extract_and_verify_claims(script)

    @staticmethod
    async def extract_and_verify_hypotheses(script: str) -> Dict[str, Any]:
        return await extract_and_verify_hypotheses(script)

    @staticmethod
    async def rewrite_safely(claim_text: str, sentence: str, reason: str = "") -> str:
        return await rewrite_claim_safely(claim_text, sentence, reason)
