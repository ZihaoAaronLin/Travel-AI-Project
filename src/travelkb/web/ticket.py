"""把一份核验装成一张票：内容压缩，后面跟上签名，交给网页拿着。

票上写了什么，拿着的人看得见；但改一个字，签名就对不上，因为算签名的密钥只有后台有。
"""

import base64
import hashlib
import hmac
import json
import zlib


class BadTicket(Exception):
    """票不是我们发的，或者被改过。"""


def seal(content: dict, secret: bytes) -> str:
    packed = zlib.compress(json.dumps(content, ensure_ascii=False).encode())
    body = base64.urlsafe_b64encode(packed)
    return f"{body.decode()}.{_sign(body, secret)}"


def unseal(ticket: str, secret: bytes) -> dict:
    body, _, sign = ticket.partition(".")
    # 先对签名，对上了才解压：外面来的压缩包，解开可能有几个 G
    # compare_digest 不管对到第几个字都花一样久，猜签名的人没法从快慢里试出来
    if not hmac.compare_digest(sign.encode(), _sign(body.encode(), secret).encode()):
        raise BadTicket("签名对不上")
    return json.loads(zlib.decompress(base64.urlsafe_b64decode(body)))


def _sign(body: bytes, secret: bytes) -> str:
    return base64.urlsafe_b64encode(hmac.digest(secret, body, hashlib.sha256)).decode()
