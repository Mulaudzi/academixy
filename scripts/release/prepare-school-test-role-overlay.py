"""Build an inverse-verified Test role overlay from the protected live readback."""
import hashlib
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / 'storage/deployments/test-role-live-readback-20261130'
OUT = BASE / 'candidate'
ENTRY = 'index-finance-4ff2c18a7870.js'
LAYOUT = 'DashboardLayout-finance-b0980eadc5be.js'
PINS = {
    'index.html': '726996acf0fbf8094b245748cf15d2074ec2c92dc2f7bd952afb526b1f9142f0',
    'api/index.php': 'efa619ae14ff725e382142606f76fe7e983581c87126c32469a9f77b87b36319',
    'api/controllers/AuthController.php': '635dee868f73514800dd02af84b6d3012337e138d86006dabdc311d0d3578a67',
    'api/controllers/CentralAuthController.php': '73e20ff31a57cf0c3b99d5efb3843c6562a1dae1b9f6a253914b0773034f8d5d',
    'api/middleware/AuthMiddleware.php': '420fe7cc3ec7b5c4bf93e49b75b970cd897bc008317573110d0b740088d58d85',
    'api/routes/api.php': 'de76e96ce6245bad85d8f016c1eab5ba59f736fe31e71f14d036014c2525d29c',
    ENTRY: '4ff2c18a7870508380ec2cb238c9e2881c66d1e470b64bda16de4a54d3b1aadc',
    LAYOUT: 'b0980eadc5be07e35a2c980ea40a3c0acc14f2368d880ec32b176815f49a64db',
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def between(content, start, end):
    position = content.index(start)
    return content[position:content.index(end, position)]


def overlay(original, edits):
    data = original
    for before, after in edits:
        if data.count(before) != 1 or before == after:
            raise RuntimeError('Unexpected live source anchor: ' + before[:90])
        data = data.replace(before, after, 1)
        if data.count(after) != 1:
            raise RuntimeError('Ambiguous inverse overlay')
    check = data
    for before, after in reversed(edits):
        if check.count(after) != 1:
            raise RuntimeError('Overlay is not reversible')
        check = check.replace(after, before, 1)
    if check != original:
        raise RuntimeError('Overlay failed inverse byte-content verification')
    return data


def main():
    original, endings = {}, {}
    for path, expected in PINS.items():
        data = (BASE/path).read_bytes()
        if sha(data) != expected:
            raise RuntimeError('Live baseline drift: ' + path)
        endings[path] = '\r\n' if b'\r\n' in data and b'\n' not in data.replace(b'\r\n', b'') else '\n'
        original[path] = data.decode('utf-8').replace(endings[path], '\n')

    candidate = {}
    path = 'api/index.php'
    source = (ROOT/path).read_text(encoding='utf-8')
    gate = between(source, '    if (preg_match(\'/^Bearer', "    if(($method==='POST'")
    anchor = '$coreTransaction = null;\ntry {\n'
    candidate[path] = overlay(original[path], [(anchor, anchor + gate)])

    path = 'api/controllers/AuthController.php'
    source = (ROOT/path).read_text(encoding='utf-8')
    fields = between(source, "        $user['school_test_roles']", '        return ApiResponse::success($user')
    method = between(source, '    public function startSchoolTestRole', '    public function schools')
    anchor = '    public function schools() {'
    candidate[path] = overlay(original[path], [
        ("        $user['finance_pilot']=ProviderDisableGuard::pilotFinanceAvailable($payload);\n", fields),
        (anchor, method + anchor),
    ])

    path = 'api/middleware/AuthMiddleware.php'
    source = (ROOT/path).read_text(encoding='utf-8')
    guard = between(source, "        if (isset($payload['school_role_test']))", '        $schoolId = (int)($payload')
    claims = between(source, '        if ($schoolRoleTest !== null)', '        $payload = self::base64UrlEncode(json_encode($claims));')
    anchor = '        $schoolId = (int)($payload[\'school_id\'] ?? 0);'
    candidate[path] = overlay(original[path], [
        ("require_once __DIR__ . '/../config/config.php';", "require_once __DIR__ . '/../config/config.php';\nrequire_once __DIR__ . '/../services/SchoolRoleTest.php';"),
        (anchor, guard + anchor),
        ('?array $centralProof = null) {', '?array $centralProof = null, ?array $schoolRoleTest = null) {'),
        ('        $payload = self::base64UrlEncode(json_encode($claims));', claims + '        $payload = self::base64UrlEncode(json_encode($claims));'),
    ])

    path = 'api/routes/api.php'
    anchor = "        'GET:auth/schools' => fn($p) => (new AuthController())->schools(),"
    candidate[path] = overlay(original[path], [(anchor, anchor+"\n        'POST:auth/test-role' => fn($p) => (new AuthController())->startSchoolTestRole($p),")])
    path = 'api/services/SchoolRoleTest.php'
    candidate[path] = (ROOT/path).read_bytes().decode('utf-8')

    # Keep the original deployed chunks and exports, and transplant the same tab-local role session.
    entry = overlay(original[ENTRY], [
        ('setToken(e){this.token=e,', 'setToken(e){this.exitSchoolTestRole();this.token=e,'),
        ('getToken(){return this.token||=', 'getSchoolTestToken(){try{return sessionStorage.getItem("academixy_school_test_token")}catch{return null}}'
          'exitSchoolTestRole(){try{sessionStorage.removeItem("academixy_school_test_token")}catch{}}'
          'async startSchoolTestRole(role){const token=localStorage.getItem("auth_token");if(!token)throw Error("Sign in again before switching test roles.");'
          'const result=await this.post("/auth/test-role",{role});if(token!==localStorage.getItem("auth_token"))throw Error("Your sign-in changed. Try again.");'
          'sessionStorage.setItem("academixy_school_test_token",result.data.token)}'
          'getToken(){const preview=this.getSchoolTestToken();if(preview)return preview;return this.token||='),
        ('clearToken(){this.token=null,', 'clearToken(){this.exitSchoolTestRole();this.token=null,'),
        ('let l=this.getToken();l&&c.set', 'let l=e==="/auth/test-role"?localStorage.getItem("auth_token"):this.getToken();l&&c.set'),
        ('&&(n(null),U.clearToken())', '&&(U.getSchoolTestToken()?(U.exitSchoolTestRole(),window.location.replace("/dashboard")):(n(null),U.clearToken()))'),
        ('localStorage.setItem(`academixy_user`,JSON.stringify(t)),v||i(t.role)', '!U.getSchoolTestToken()&&localStorage.setItem(`academixy_user`,JSON.stringify(t)),(!v||t.school_test_role_active)&&i(t.role)'),
        ('localStorage.setItem(`academixy_view_role`,r)', '!U.getSchoolTestToken()&&localStorage.setItem(`academixy_view_role`,r)'),
        ('b=()=>{f(),g([]),c(!1),U.logout()', 'b=()=>{if(U.getSchoolTestToken()){U.exitSchoolTestRole();window.location.replace("/dashboard");return}f(),g([]),c(!1),U.logout()'),
        ('if(a||!h)return;let e=!0;return f(!1),l(null),m(!1),U.getTutorialProgress()', 'if(a||!h||n?.school_test_role_active)return;let e=!0;return f(!1),l(null),m(!1),U.getTutorialProgress()'),
        ('children:[e,!a&&d&&c&&!o&&', 'children:[e,!a&&!n?.school_test_role_active&&d&&c&&!o&&'),
        ('r.startsWith(`/dashboard/developer`)&&t.role!==`developer`', 'r.startsWith(`/dashboard/developer`)&&(t.role!==`developer`||t.school_test_role_active)'),
    ])
    layout = overlay(original[LAYOUT], [
        ('function eo({children:e})', '''function SchoolTestRoleControl({user}) {
  const [busy,setBusy]=U.useState(false), [error,setError]=U.useState("");
  const roles=user?.school_test_roles??[];
  if(!roles.length)return null;
  async function select(role) {
    if(busy)return;
    if(!role){_.exitSchoolTestRole();window.location.assign("/dashboard");return;}
    setBusy(true);setError("");
    try{await _.startSchoolTestRole(role);window.location.assign("/dashboard");}
    catch(problem){setError(problem instanceof Error?problem.message:"Could not switch test roles.");setBusy(false);}
  }
  return W.jsxs("div",{className:"flex flex-wrap items-center gap-2",children:[
    W.jsxs(Wr,{children:[
      W.jsx(Gr,{asChild:true,children:W.jsx(f,{variant:"outline",size:"sm",disabled:busy,children:"Test role"})}),
      W.jsx(Jr,{align:"end",children:roles.map(role=>W.jsx(Yr,{onSelect:()=>void select(role),children:Y[role].label},role))})
    ]}),
    user.school_test_role_active&&W.jsx(f,{variant:"outline",size:"sm",disabled:busy,onClick:()=>void select(""),children:"Exit test role"}),
    error&&W.jsx("p",{role:"alert",className:"text-xs text-destructive",children:error})
  ]});
}
function eo({children:e})'''),
        ('(0,W.jsx)(ei,{currentRole:w,onRoleChange:F,isDeveloper:T})',
         'W.jsx(SchoolTestRoleControl,{user:C}),(0,W.jsx)(ei,{currentRole:w,onRoleChange:F,isDeveloper:T&&!C?.school_test_role_active})'),
        ('(0,W.jsx)(`main`,{className:`p-4 lg:p-6`,children:e})',
         'W.jsxs("main",{className:"p-4 lg:p-6",children:[C?.school_test_role_active&&W.jsxs("p",{role:"status",className:"mb-4 rounded-md border bg-muted p-3 text-sm",children:["Read-only school test role · ",Y[C.role].label]}),e]})'),
        ('P=()=>{E(),S(`/login`)}', 'P=()=>{E(),C?.school_test_role_active||S(`/login`)}'),
    ])
    new_entry = f'index-test-role-{sha(entry.encode())[:12]}.js'
    new_layout = f'DashboardLayout-test-role-{sha(layout.encode())[:12]}.js'
    candidate['assets/'+new_entry] = entry
    candidate['assets/'+new_layout] = layout
    html = original['index.html']
    target = '"'+ '/assets/'+ENTRY +'"'
    if html.count(target) != 3: raise RuntimeError('Unexpected entry aliases')
    target_layout = '"'+ '/assets/'+LAYOUT +'"'
    if html.count(target_layout) != 1: raise RuntimeError('Unexpected DashboardLayout alias')
    candidate['index.html'] = html.replace(target, '"/assets/'+new_entry+'"').replace(target_layout, '"/assets/'+new_layout+'"')

    encoded = {}
    for path, value in candidate.items():
        dest = OUT/path
        dest.parent.mkdir(parents=True, exist_ok=True)
        encoded[path] = value.replace('\n', endings.get(path,'\n')).encode('utf-8')
        dest.write_bytes(encoded[path])
        if path.endswith('.php'):
            subprocess.run(['php','-l',str(dest)], check=True, capture_output=True)
        elif path.endswith('.js'):
            subprocess.run(['node','--input-type=module','--check'], input=dest.read_bytes(), check=True, capture_output=True)
    manifest = {path: sha(content) for path, content in encoded.items()}
    (OUT/'manifest.json').write_text(json.dumps({'baseline':PINS,'candidate':manifest}, indent=2)+'\n', encoding='utf-8')
    print(json.dumps({'candidate_files':len(candidate),'manifest': str(OUT/'manifest.json')}))


if __name__ == '__main__':
    main()
