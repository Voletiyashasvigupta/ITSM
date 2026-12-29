var NorthstarJwtVerifier = Class.create();
NorthstarJwtVerifier.prototype = {
    initialize: function() {
        this.expectedIssuer = String(gs.getProperty('northstar.jwt.issuer', 'northstar-auth') || 'northstar-auth').trim();
        this.expectedAudience = String(gs.getProperty('northstar.jwt.audience', 'northstar-portal') || 'northstar-portal').trim();
        this.clockSkewSec = 30;
    },

    /**
     * Verifies X-Northstar-JWT (HS256) server-side.
     * Fails closed if secret property is missing, token is malformed, signature mismatches,
     * issuer/audience mismatch, or token is expired / not yet valid.
     * Returns { ok: true, claims: {...}, user: {...}, roles: [...] } or { ok: false, status: 401|403|503, message: '...' }.
     */
    verifyRequest: function(request) {
        var secret = String(gs.getProperty('northstar.jwt.secret', '') || '');
        if (!secret || secret.length < 32) {
            return { ok: false, status: 503, message: 'Server-side JWT verifier secret is not configured.' };
        }
        var token = String(request.getHeader('X-Northstar-JWT') || request.getHeader('x-northstar-jwt') || '').trim();
        if (!token) {
            return { ok: false, status: 401, message: 'Missing X-Northstar-JWT header.' };
        }
        var parts = token.split('.');
        if (parts.length !== 3) {
            return { ok: false, status: 401, message: 'Malformed JWT.' };
        }

        var header;
        var claims;
        try {
            header = JSON.parse(this._base64UrlDecodeToUtf8(parts[0]));
            claims = JSON.parse(this._base64UrlDecodeToUtf8(parts[1]));
        } catch (e) {
            return { ok: false, status: 401, message: 'Unable to parse JWT header or payload.' };
        }

        if (!header || header.alg !== 'HS256') {
            return { ok: false, status: 401, message: 'Unsupported JWT algorithm; HS256 is required.' };
        }

        var signingInput = parts[0] + '.' + parts[1];
        var expectedSig = this._hmacSha256Base64Url(secret, signingInput);
        if (!this._constantTimeEquals(expectedSig, parts[2])) {
            return { ok: false, status: 401, message: 'Invalid JWT signature.' };
        }

        var nowSec = Math.floor(new Date().getTime() / 1000);
        if (typeof claims.exp !== 'number' || !isFinite(claims.exp) || nowSec >= (claims.exp + this.clockSkewSec)) {
            return { ok: false, status: 401, message: 'JWT has expired.' };
        }
        if (typeof claims.nbf === 'number' && isFinite(claims.nbf) && (nowSec + this.clockSkewSec) < claims.nbf) {
            return { ok: false, status: 401, message: 'JWT is not yet valid.' };
        }
        if (String(claims.iss || '') !== this.expectedIssuer) {
            return { ok: false, status: 401, message: 'Invalid JWT issuer.' };
        }
        if (!this._audienceMatches(claims.aud, this.expectedAudience)) {
            return { ok: false, status: 401, message: 'Invalid JWT audience.' };
        }

        var roles = this._extractRoles(claims);
        var isInternalService = this._hasAny(roles, ['INTERNAL_SERVICE']);
        var resolvedUser = this._resolveActiveUser(claims, isInternalService);
        if (!resolvedUser) {
            return { ok: false, status: 403, message: 'Authenticated caller does not map to an active ServiceNow user.' };
        }

        return {
            ok: true,
            claims: claims,
            user: resolvedUser,
            roles: roles,
            isInternalService: isInternalService,
            isAdmin: this._hasAny(roles, ['ADMIN', 'MANAGER_ADMIN']),
            isManagerOrSupport: isInternalService || this._hasAny(roles, [
                'ADMIN', 'MANAGER_ADMIN', 'MANAGER', 'ITSM_ANALYST', 'ITSM_MANAGER',
                'ASSET_MANAGER', 'ASSET_TECHNICIAN', 'CHANGE_MANAGER', 'PROBLEM_MANAGER', 'PROBLEM_ANALYST'
            ]),
            canCreateChange: this._hasAny(roles, [
                'MANAGER', 'MANAGER_ADMIN', 'ADMIN', 'CHANGE_MANAGER', 'ITSM_MANAGER'
            ])
        };
    },

    _audienceMatches: function(aud, expected) {
        if (!expected) return false;
        if (typeof aud === 'string') return aud === expected;
        if (aud instanceof Array) {
            for (var i = 0; i < aud.length; i++) {
                if (String(aud[i]) === expected) return true;
            }
        }
        return false;
    },

    _extractRoles: function(claims) {
        var out = [];
        var raw = claims.roles;
        if (raw instanceof Array) {
            for (var i = 0; i < raw.length; i++) {
                var r = String(raw[i] || '').trim().toUpperCase();
                if (r && out.indexOf(r) === -1) out.push(r);
            }
        }
        return out;
    },

    _hasAny: function(roles, allowed) {
        for (var i = 0; i < allowed.length; i++) {
            if (roles.indexOf(allowed[i]) !== -1) return true;
        }
        return false;
    },

    _resolveActiveUser: function(claims, isInternalService) {
        var gr;
        var snId = String(claims.servicenow_sys_id || '').trim();
        if (/^[0-9a-fA-F]{32}$/.test(snId)) {
            gr = new GlideRecordSecure('sys_user');
            if (gr.get(snId) && gr.getValue('active') === '1') {
                return this._toUserObj(gr);
            }
        }
        var uname = String(claims.username || claims.preferred_username || '').trim();
        if (uname) {
            gr = new GlideRecordSecure('sys_user');
            gr.addQuery('user_name', uname);
            gr.addQuery('active', true);
            gr.setLimit(1);
            gr.query();
            if (gr.next()) return this._toUserObj(gr);
        }
        var email = String(claims.email || '').trim();
        if (email) {
            gr = new GlideRecordSecure('sys_user');
            gr.addQuery('email', email);
            gr.addQuery('active', true);
            gr.setLimit(1);
            gr.query();
            if (gr.next()) return this._toUserObj(gr);
        }
        if (isInternalService) {
            gr = new GlideRecordSecure('sys_user');
            gr.addQuery('user_name', 'northstar.integration');
            gr.addQuery('active', true);
            gr.setLimit(1);
            gr.query();
            if (gr.next()) return this._toUserObj(gr);
        }
        return null;
    },

    _toUserObj: function(gr) {
        return {
            sys_id: gr.getUniqueValue(),
            user_name: String(gr.getValue('user_name') || ''),
            name: String(gr.getValue('name') || ''),
            email: String(gr.getValue('email') || '')
        };
    },

    _constantTimeEquals: function(a, b) {
        var s1 = String(a || '');
        var s2 = String(b || '');
        var len = s1.length;
        if (len !== s2.length) return false;
        var diff = 0;
        for (var i = 0; i < len; i++) {
            diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
        }
        return diff === 0;
    },

    _utf8ToBytes: function(str) {
        var bytes = [];
        for (var i = 0; i < str.length; i++) {
            var c = str.charCodeAt(i);
            if (c < 0x80) {
                bytes.push(c);
            } else if (c < 0x800) {
                bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
            } else if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) {
                var c2 = str.charCodeAt(++i);
                var cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
                bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
            } else {
                bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
            }
        }
        return bytes;
    },

    _bytesToBase64Url: function(bytes) {
        var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
        var out = '';
        for (var i = 0; i < bytes.length; i += 3) {
            var b0 = bytes[i];
            var has1 = i + 1 < bytes.length;
            var has2 = i + 2 < bytes.length;
            var b1 = has1 ? bytes[i + 1] : 0;
            var b2 = has2 ? bytes[i + 2] : 0;
            out += chars.charAt(b0 >> 2);
            out += chars.charAt(((b0 & 0x03) << 4) | (b1 >> 4));
            if (has1) out += chars.charAt(((b1 & 0x0f) << 2) | (b2 >> 6));
            if (has2) out += chars.charAt(b2 & 0x3f);
        }
        return out;
    },

    _base64UrlDecodeToUtf8: function(input) {
        var b64 = String(input || '').replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4 !== 0) b64 += '=';
        var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
        var bytes = [];
        for (var i = 0; i < b64.length; i += 4) {
            var e1 = chars.indexOf(b64.charAt(i));
            var e2 = chars.indexOf(b64.charAt(i + 1));
            var e3 = b64.charAt(i + 2) === '=' ? -1 : chars.indexOf(b64.charAt(i + 2));
            var e4 = b64.charAt(i + 3) === '=' ? -1 : chars.indexOf(b64.charAt(i + 3));
            bytes.push((e1 << 2) | (e2 >> 4));
            if (e3 !== -1) bytes.push(((e2 & 15) << 4) | (e3 >> 2));
            if (e4 !== -1) bytes.push(((e3 & 3) << 6) | e4);
        }
        var out = '';
        for (var j = 0; j < bytes.length; ) {
            var b = bytes[j++];
            if (b < 0x80) {
                out += String.fromCharCode(b);
            } else if ((b & 0xe0) === 0xc0) {
                out += String.fromCharCode(((b & 0x1f) << 6) | (bytes[j++] & 0x3f));
            } else if ((b & 0xf0) === 0xe0) {
                out += String.fromCharCode(((b & 0x0f) << 12) | ((bytes[j++] & 0x3f) << 6) | (bytes[j++] & 0x3f));
            } else {
                var cp = ((b & 0x07) << 18) | ((bytes[j++] & 0x3f) << 12) | ((bytes[j++] & 0x3f) << 6) | (bytes[j++] & 0x3f);
                cp -= 0x10000;
                out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
            }
        }
        return out;
    },

    _hmacSha256Base64Url: function(keyStr, msgStr) {
        var keyBytes = this._utf8ToBytes(keyStr);
        if (keyBytes.length > 64) keyBytes = this._sha256Bytes(keyBytes);
        var oKey = [];
        var iKey = [];
        for (var i = 0; i < 64; i++) {
            var kb = i < keyBytes.length ? keyBytes[i] : 0;
            oKey.push(kb ^ 0x5c);
            iKey.push(kb ^ 0x36);
        }
        var innerHash = this._sha256Bytes(iKey.concat(this._utf8ToBytes(msgStr)));
        var outerHash = this._sha256Bytes(oKey.concat(innerHash));
        return this._bytesToBase64Url(outerHash);
    },

    _sha256Bytes: function(msg) {
        var K = [
            0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
            0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
            0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
            0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
            0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
            0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
            0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
            0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
        ];
        var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
        var bytes = msg.slice(0);
        var bitLen = bytes.length * 8;
        bytes.push(0x80);
        while ((bytes.length % 64) !== 56) bytes.push(0);
        var hi = Math.floor(bitLen / 0x100000000);
        var lo = bitLen >>> 0;
        bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
        bytes.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

        var rotr = function(x, n) { return (x >>> n) | (x << (32 - n)); };
        var W = new Array(64);
        for (var i = 0; i < bytes.length; i += 64) {
            for (var t = 0; t < 16; t++) {
                W[t] = (bytes[i + t*4] << 24) | (bytes[i + t*4 + 1] << 16) | (bytes[i + t*4 + 2] << 8) | bytes[i + t*4 + 3];
            }
            for (var t2 = 16; t2 < 64; t2++) {
                var s0 = rotr(W[t2-15], 7) ^ rotr(W[t2-15], 18) ^ (W[t2-15] >>> 3);
                var s1 = rotr(W[t2-2], 17) ^ rotr(W[t2-2], 19) ^ (W[t2-2] >>> 10);
                W[t2] = (W[t2-16] + s0 + W[t2-7] + s1) | 0;
            }
            var a=H[0], b=H[1], c=H[2], d=H[3], e=H[4], f=H[5], g=H[6], h=H[7];
            for (var t3 = 0; t3 < 64; t3++) {
                var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
                var ch = (e & f) ^ ((~e) & g);
                var temp1 = (h + S1 + ch + K[t3] + W[t3]) | 0;
                var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
                var maj = (a & b) ^ (a & c) ^ (b & c);
                var temp2 = (S0 + maj) | 0;
                h = g; g = f; f = e; e = (d + temp1) | 0;
                d = c; c = b; b = a; a = (temp1 + temp2) | 0;
            }
            H[0]=(H[0]+a)|0; H[1]=(H[1]+b)|0; H[2]=(H[2]+c)|0; H[3]=(H[3]+d)|0;
            H[4]=(H[4]+e)|0; H[5]=(H[5]+f)|0; H[6]=(H[6]+g)|0; H[7]=(H[7]+h)|0;
        }
        var out = [];
        for (var j = 0; j < 8; j++) {
            out.push((H[j] >>> 24) & 0xff, (H[j] >>> 16) & 0xff, (H[j] >>> 8) & 0xff, H[j] & 0xff);
        }
        return out;
    },

    type: 'NorthstarJwtVerifier'
};
