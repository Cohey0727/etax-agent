"""paddle_worker.py — PaddleOCR（PP-OCRv6 small・日本語）の推論ワーカー。

packages/ocr の paddleEngine.ts から子プロセスとして起動され、標準入力の
JSON Lines（{"id", "imageBase64"}）を受けて、標準出力へ
{"id", "text", "confidence"} を返す。起動完了時は {"ready": true} を出す。
このファイルが本リポジトリで唯一の Python コードであり、OCR コンテナの
中だけで動く（例外の理由は docs/gaps.md の G20 を参照）。
"""
import base64
import io
import json
import os
import sys

os.environ.setdefault("FLAGS_use_mkldnn", "0")

import numpy as np  # noqa: E402
from PIL import Image, ImageOps  # noqa: E402
from paddleocr import PaddleOCR  # noqa: E402

Image.MAX_IMAGE_PIXELS = 40_000_000
MAX_EDGE_PX = 2560


def main() -> None:
    ocr = PaddleOCR(
        lang="japan",
        enable_mkldnn=False,
        use_doc_orientation_classify=False,
        use_doc_unwarping=False,
        use_textline_orientation=False,
        text_detection_model_name="PP-OCRv6_small_det",
        text_recognition_model_name="PP-OCRv6_small_rec",
    )
    print(json.dumps({"ready": True}), flush=True)
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        request_id = None
        try:
            request = json.loads(line)
            request_id = request.get("id")
            data = base64.b64decode(request["imageBase64"], validate=True)
            with Image.open(io.BytesIO(data)) as raw_image:
                transposed = ImageOps.exif_transpose(raw_image)
                transposed.thumbnail((MAX_EDGE_PX, MAX_EDGE_PX))
                image = np.array(transposed.convert("RGB"))
            texts: list[str] = []
            scores: list[float] = []
            for result in ocr.predict(image):
                payload = result.json["res"]
                texts.extend(str(t) for t in payload.get("rec_texts", []))
                scores.extend(float(s) for s in payload.get("rec_scores", []))
            confidence = round(sum(scores) / len(scores) * 100, 1) if scores else 0
            print(
                json.dumps({"id": request_id, "text": "\n".join(texts), "confidence": confidence}),
                flush=True,
            )
        except Exception as e:  # noqa: BLE001
            print(json.dumps({"id": request_id, "error": str(e)}), flush=True)


if __name__ == "__main__":
    main()
