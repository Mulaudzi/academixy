<?php
declare(strict_types=1);

require_once __DIR__.'/../services/WorkspaceNavigation.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/LufunoGeminiClient.php';
require_once __DIR__.'/../middleware/RateLimitMiddleware.php';

final class LufunoController
{
    private const PILOT_SCHOOL = 'cdb8e45382e08';
    private const PILOT_KEY = '/home/sxndfomx/academixy-private-config/lufuno-ieosuia-pilot.key';

    private static function schoolProfile(array $actor, bool $allowPreview = false): array|false
    {
        if (in_array($actor['role'] ?? '', ['student','driver'], true)
            || (!$allowPreview && isset($actor['school_role_test'])) || isset($actor['impersonated_by']) || isset($actor['impersonation'])) {
            return false;
        }
        $query = getDB()->prepare("SELECT school_type, school_code FROM schools WHERE id=? AND status='active'");
        $query->execute([(int)($actor['school_id'] ?? 0)]);
        $profile = $query->fetch(PDO::FETCH_ASSOC);
        if (!$profile) return false;
        if (getenv('APP_ENV') !== 'local' && !hash_equals(self::PILOT_SCHOOL, (string)$profile['school_code'])) {
            return false;
        }

        return $profile;
    }

    public function availability(): array
    {
        header('Cache-Control: no-store');
        $actor = AuthMiddleware::authenticate();
        if (in_array($actor['role'], ['student','driver'], true)) return ApiResponse::error('Lufuno is unavailable for this role.', 403);
        return ApiResponse::success(['available'=>self::schoolProfile($actor,true) !== false]);
    }

    public static function assessmentProvider(array $actor): array
    {
        return self::schoolProfile($actor) ? self::geminiConfiguration() : ['', '', ''];
    }

    private static function geminiConfiguration(): array
    {
        if (getenv('APP_ENV') === 'local') {
            return [
                getenv('ACADEMIXY_LUFUNO_GEMINI_ENABLED') === 'true' ? trim((string)getenv('ACADEMIXY_GEMINI_API_KEY')) : '',
                trim((string)getenv('ACADEMIXY_GEMINI_PROVIDER')) ?: 'ai_studio',
                trim((string)getenv('ACADEMIXY_GEMINI_PROJECT')),
            ];
        }

        $file = self::PILOT_KEY;
        $permissions = !is_link($file) && is_file($file) ? @fileperms($file) : false;
        $key = $permissions !== false && ($permissions & 0077) === 0
            ? trim((string)@file_get_contents($file, false, null, 0, 513))
            : '';

        return [strlen($key) < 513 ? $key : '', 'ai_studio', ''];
    }

    private const PUBLIC_PAGES = [
        '/'=>['Academixy','Academixy helps schools manage learners, staff, attendance, school communications and teaching work. Use Features to explore the product or Register to start school setup.'],
        '/features'=>['Features','Browse the school management, academic and communication tools. Feature availability can depend on the school and account role.'],
        '/pricing'=>['Pricing','Review the plans shown on the Pricing page for current prices and entitlements.'],
        '/register'=>['Register a school','Start school registration, continue through IEOSUIA Auth, and enter the school information. If an existing school matches, select its directory entry. An unlisted school may need a supporting PDF for review.'],
        '/login'=>['Sign in','Continue with your IEOSUIA account. If you need a password reset, use Forgot Password on the IEOSUIA sign-in screen.'],
        '/help-center'=>['Support','Browse Support guides. Sign in to see the guides and workflows available in your school workspace.'],
    ];

    private static function publicBudgetAvailable(): bool
    {
        $path = getenv('APP_ENV') === 'production'
            ? dirname(self::PILOT_KEY).'/lufuno-public-usage'
            : sys_get_temp_dir().'/academixy-lufuno-public-usage';
        if (is_link($path)) return false;
        $file = @fopen($path, 'c+');
        if (!$file) return false;
        try {
            if (!flock($file, LOCK_EX)) return false;
            $hour = intdiv(time(), 3600);
            $stored = json_decode((string)stream_get_contents($file, 128), true);
            $count = ($stored['hour'] ?? null) === $hour ? (int)($stored['count'] ?? 0) : 0;
            if ($count >= 120) return false;
            $entry = json_encode(['hour'=>$hour, 'count'=>$count + 1], JSON_THROW_ON_ERROR);
            rewind($file);
            return ftruncate($file, 0) && fwrite($file, $entry) === strlen($entry) && fflush($file);
        } finally {
            fclose($file);
        }
    }

    public function publicAsk(array $input): array
    {
        header('Cache-Control: no-store');
        $headers = array_change_key_case(getallheaders(), CASE_LOWER);
        if (!empty($headers['authorization'])) {
            $actor = AuthMiddleware::authenticate();
            if (in_array($actor['role'], ['student','driver'], true)) return ApiResponse::error('Lufuno is unavailable for this role.', 403);
        }
        $question = $input['question'] ?? null;
        if (!is_string($question) || !mb_check_encoding($question, 'UTF-8')
            || mb_strlen(trim($question)) < 2 || mb_strlen($question) > 800) {
            return ApiResponse::error('Enter a message between 2 and 800 characters.', 422);
        }
        $question = trim($question);
        $history = self::readHistory($input['history'] ?? []);
        if ($history === null) return ApiResponse::error('Invalid chat history.', 422);
        $page = is_string($input['page'] ?? null) && isset(self::PUBLIC_PAGES[$input['page']]) ? $input['page'] : '/';
        $topicText = mb_strtolower($question);
        $destination = match (true) {
            str_contains($topicText, 'pric'), str_contains($topicText, 'plan') => '/pricing',
            str_contains($topicText, 'sign in'), str_contains($topicText, 'password') => '/login',
            str_contains($topicText, 'register'), str_contains($topicText, 'sign up') => '/register',
            str_contains($topicText, 'features') => '/features',
            default => $page,
        };
        [$title, $content] = self::PUBLIC_PAGES[$destination];
        $steps = [['title'=>$title,'content'=>$content,'path'=>$destination]];
        $social = self::socialReply($question);
        $answer = $social ?? $content;
        $source = $social ? 'chat' : 'guides';
        [$key, $provider, $project] = self::geminiConfiguration();
        $address = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
        $rate = (new RateLimitMiddleware())->check('help/assistant', 'public:'.$address);
        if ($rate['allowed'] && $key !== '' && function_exists('curl_init') && self::publicBudgetAvailable()) {
            $generated = (new LufunoGeminiClient())->answer($question, $steps, $key, $provider, $project, $history, $page);
            if ($generated !== null) {
                $answer = $generated;
                $source = 'gemini';
            }
        }
        return ApiResponse::success([
            'answer'=>$answer, 'links'=>$social ? [] : [['label'=>$title,'path'=>$destination]], 'source'=>$source,
            'ai_unavailable'=>$source !== 'gemini',
        ]);
    }

    public function ask(array $input): array
    {
        header('Cache-Control: no-store');
        $actor = AuthMiddleware::authenticate();
        $profile = self::schoolProfile($actor,true);
        if (!$profile) return ApiResponse::error('Lufuno is unavailable for this school session.', 403);
        $question = $input['question'] ?? null;
        if (!is_string($question) || !mb_check_encoding($question, 'UTF-8')
            || mb_strlen(trim($question)) < 2 || mb_strlen($question) > 800) {
            return ApiResponse::error('Enter a message between 2 and 800 characters.', 422);
        }
        $question = trim($question);
        $history = self::readHistory($input['history'] ?? []);
        if ($history === null) return ApiResponse::error('Invalid chat history.', 422);

        $social = self::socialReply($question);
        $steps = [];
        $page = '/help-center';
        if ($social === null) {
            $navigation = WorkspaceNavigation::forSession(getDB(), $actor, [
                'school_type'=>$profile['school_type'],
                'finance_pilot'=>ProviderDisableGuard::pilotFinanceAvailable($actor),
            ]);
            if (is_string($input['page'] ?? null) && in_array($input['page'], $navigation['pages'], true)) {
                $page = $input['page'];
            }
            // Never send school readiness or relationship data to a model.
            if (in_array('/dashboard/school-setup',$navigation['pages'],true)
                && ($page==='/dashboard/school-setup' || preg_match('/\b(set\s*up|onboard(?:ing)?|checklist|ready for teaching)\b/iu',$question))
                && preg_match('/\b(next|missing|remaining|left|finish|incomplete|progress|ready|start|complete|outstanding)\b/iu',$question)) {
                require_once __DIR__.'/../services/SchoolSetup.php';
                $ops=SchoolOperations::forActor($actor);
                if ($ops && $ops->ownSession && ($ops->owner || in_array($ops->role,['admin','master'],true))) {
                    $progress=(new SchoolSetup($ops))->progress();
                    $remaining=array_values(array_filter($progress['steps'],static fn($step)=>!$step['optional'] && !$step['done']));
                    $next=array_column(array_slice($remaining,0,3),'label');
                    return ApiResponse::success([
                        'answer'=>$next?'Open School setup. Start with '.implode(', then ',$next).'. Choose Check progress when you return.':
                            'Your school has completed the essentials. You can now review guardian links and contact choices.',
                        'links'=>[['label'=>'School setup','path'=>'/dashboard/school-setup']],
                        'source'=>'checklist','local_only'=>true,'ai_unavailable'=>false,'gemini_unavailable'=>false,
                    ]);
                }
            }
            $context = self::followUpContext($question, $history);
            $steps = self::findGuidance($question, [], $actor['role'], $navigation['pages']);
            if (!$steps && $page !== '/help-center') {
                $steps = self::findGuidance($question, [], $actor['role'], [$page]);
            }
            if (!$steps && $context) {
                $steps = self::findGuidance($question, $context, $actor['role'], $navigation['pages']);
            }
        }

        $answer = $social ?? ($steps
            ? implode("\n\n", array_column(array_slice($steps, 0, 2), 'content'))
            : 'I can help you work through Academixy. Which page are you on, or what are you trying to get done?');
        $source = $steps ? 'guides' : 'chat';
        // Older open tabs still show a provider toggle. Respect that version's setting until they reload.
        $useAI = ($input['chat_version'] ?? null) === 2 || ($input['use_gemini'] ?? false) === true;
        [$key, $provider, $project] = $useAI && !isset($actor['school_role_test']) ? self::geminiConfiguration() : ['', '', ''];
        if ($key !== '' && function_exists('curl_init')) {
            $rate = (new RateLimitMiddleware())->check('help/assistant', (string)$actor['user_id']);
            if (!$rate['allowed']) return ApiResponse::error('Please wait a minute before asking Lufuno again.', 429);
            $generated = (new LufunoGeminiClient())->answer($question, $steps, $key, $provider, $project, $history, $page);
            if ($generated !== null) {
                $answer = $generated;
                $source = 'gemini';
            }
        }

        $links = [];
        foreach ($steps as $step) {
            $links[$step['path']] ??= ['label'=>$step['title'], 'path'=>$step['path']];
        }
        return ApiResponse::success([
            'answer'=>$answer, 'links'=>array_values($links), 'source'=>$source,
            'ai_unavailable'=>$useAI && $source !== 'gemini',
            'gemini_unavailable'=>$useAI && $source !== 'gemini',
        ]);
    }

    public function autofill(array $input): array
    {
        header('Cache-Control: no-store');
        $actor = AuthMiddleware::authenticate();
        $profile = self::schoolProfile($actor);
        if (!$profile) return ApiResponse::error('Lufuno drafts are unavailable for this school session.', 403);
        $resource = $input['resource'] ?? null;
        $field = $input['field'] ?? null;
        $supported = [
            'tasks'=>['title','description'], 'events'=>['title','description','location'],
            'opportunities'=>['title','description','eligibility'],
            'assignments'=>['title','description'], 'subjects'=>['description'],
        ];
        if (!is_string($resource) || !is_string($field) || !in_array($field, $supported[$resource] ?? [], true)) {
            return ApiResponse::error('Drafts are unavailable for this field.', 422);
        }
        $navigation = WorkspaceNavigation::forSession(getDB(), $actor, ['school_type'=>$profile['school_type']]);
        if (($actor['school_access_level'] ?? 'view') === 'view'
            || !array_intersect(['create:/'.$resource, 'update:/'.$resource], $navigation['actions'])) {
            return ApiResponse::error('You need permission to edit this form.', 403);
        }
        $query = getDB()->prepare('SELECT name, school_type, address, city, province FROM schools WHERE id=? AND status=\'active\'');
        $query->execute([(int)$actor['school_id']]);
        $school = $query->fetch(PDO::FETCH_ASSOC);
        if (!$school) return ApiResponse::error('School not found.', 404);
        $rawTitle = $input['title'] ?? '';
        if (!is_string($rawTitle) || !mb_check_encoding($rawTitle, 'UTF-8') || mb_strlen($rawTitle) > 160) {
            return ApiResponse::error('Use a short title for the draft.', 422);
        }
        $name = trim((string)$school['name']);
        $topic = trim($rawTitle) ?: ['tasks'=>'School task','events'=>'School event','opportunities'=>'School opportunity',
            'assignments'=>'Learning assignment','subjects'=>'Subject overview'][$resource];
        $county = implode(', ', array_filter(array_map('trim', [(string)$school['city'],(string)$school['province']])));
        $variants = match ($field) {
            'location' => [implode(', ', array_unique(array_filter(array_map('trim', [(string)$school['address'],(string)$school['city'],(string)$school['province']]))))],
            'title' => [$name === '' ? $topic : $topic.' · '.$name],
            'eligibility' => [
                'Applicants should check the eligibility requirements and submit any supporting information requested by '.$name.'.',
                'Before applying, confirm who can participate, the selection criteria and which documents are needed.',
            ],
            default => [
                $topic.' for '.$name.'. Review the instructions and confirm the timing, location and next steps with the school.',
                $name.' is sharing details about '.$topic.'. Check the requirements and contact the school if anything is unclear.',
            ],
        };
        $variants = array_values(array_filter($variants));
        if (!$variants) return ApiResponse::error('The school profile has no saved location to use.', 422);
        $source = 'school';
        [$key, $provider, $project] = self::geminiConfiguration();
        if ($field !== 'location' && $key !== '' && function_exists('curl_init')) {
            $rate = (new RateLimitMiddleware())->check('help/assistant', (string)$actor['user_id']);
            if (!$rate['allowed']) return ApiResponse::error('Please wait a minute before preparing another draft.', 429);
            $prompt = 'Draft three distinct usable alternatives for the '.$field.' of this Academixy '.$resource.' form. '
                .'Return only three numbered lines. Give each alternative a slightly different tone. '
                .'Do not invent dates, venues, policies, commitments or personal information. Keep all wording editable.';
            $facts = json_encode(['name'=>$name, 'school_type'=>$school['school_type'], 'area'=>$county, 'topic'=>$topic],
                JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
            $ai = (new LufunoGeminiClient())->answer($prompt, [['title'=>'Approved school context','content'=>$facts]],
                $key, $provider, $project);
            if ($ai !== null) {
                $matches = [];
                preg_match_all('/^[ \\t]*[1-3][.)][ \\t]+(.+)$/m', $ai, $matches);
                $limit = $field === 'title' ? 160 : 850;
                $usable = array_unique(array_map(static fn($value) => mb_substr(trim($value), 0, $limit), $matches[1] ?? []));
                if (count($usable) >= 2) {
                    $variants = array_values($usable);
                    $source = 'gemini';
                }
            }
        }
        return ApiResponse::success(['field'=>$field, 'suggestions'=>$variants, 'source'=>$source, 'saved'=>false]);
    }

    private static function readHistory(mixed $input): ?array
    {
        if (!is_array($input) || !array_is_list($input) || count($input) > 5) return null;
        $history = [];
        foreach ($input as $turn) {
            $question = $turn['question'] ?? null;
            $answer = $turn['answer'] ?? null;
            if (!is_string($question) || !is_string($answer)
                || !mb_check_encoding($question, 'UTF-8') || !mb_check_encoding($answer, 'UTF-8')
                || mb_strlen($question) > 800 || mb_strlen($answer) > 1200
                || trim($question) === '' || trim($answer) === '') return null;
            $history[] = ['question'=>trim($question), 'answer'=>trim($answer)];
        }
        return $history;
    }

    private static function socialReply(string $question): ?string
    {
        $text = trim(mb_strtolower($question), " \t\r\n.!?,");
        if (preg_match("/^(?:(?:hi|hello|hey|good (?:morning|afternoon|evening))(?:[ ,]+lufuno)?(?:[ ,]+how are you)?|how are you(?: doing)?)$/uD", $text)) {
            return 'Hi! I’m here and ready to help. What are you working on in Academixy today?';
        }
        if (preg_match('/^(?:thanks|thank you|cheers)(?:[ ,]+lufuno)?$/uD', $text)) {
            return 'You’re welcome. What else can I help with?';
        }
        return null;
    }

    private static function followUpContext(string $question, array $history): array
    {
        if (!preg_match('/\\b(?:it|that|this|them|those|they|there|next|again)\\b|^\\s*(?:and|what if|why)\\b/iu', $question)) return [];
        foreach (array_reverse($history) as $turn) {
            if (self::socialReply($turn['question']) === null) return self::words($turn['question']);
        }
        return [];
    }

    private static function words(string $text): array
    {
        $words = preg_split('/[^\\p{L}\\p{N}]+/u', mb_strtolower($text), -1, PREG_SPLIT_NO_EMPTY);
        return array_values(array_unique(array_filter($words ?: [], static fn($word) =>
            mb_strlen($word) >= 3 && !in_array($word, ['how','the','that','what','can','for','and','with','academixy','where','does','this','from','about','your','you','are','any','please','show','need','help','using','would','should','could','make','they','them','there','when','with','into','tell','lufuno','school','schools'], true))));
    }

    private static function findGuidance(string $question, array $context, string $role, array $pages): array
    {
        $catalogue = json_decode(file_get_contents(__DIR__.'/../services/lufuno-guides.json'), true, 512, JSON_THROW_ON_ERROR);
        $questionWords = self::words($question);
        $pages[] = '/help-center';
        $bestSteps = [];
        $bestScore = 0;
        foreach ($catalogue as $guide) {
            if (!in_array($role, $guide['roles'], true)) continue;
            $guideSteps = $guide['steps'];
            if ($guide['title'] === 'School Branding') {
                $guideSteps[] = [
                    'path'=>'/dashboard/settings',
                    'title'=>'Change the school logo',
                    'content'=>'Open Settings, choose School, then go to School branding. Under School logo choose a PNG, JPEG or WebP image up to 2 MB and check the preview. Only members with permission to edit school settings can upload or remove the logo.',
                ];
            }
            if ($guide['title'] === 'Review reports and dashboard figures') {
                $guideSteps[] = [
                    'path'=>'/dashboard/reports',
                    'title'=>'Export or download a School Report',
                    'content'=>'Open School Reports. Select a school under Report school or choose All accessible schools. Review the figures. Under Export format choose Excel, PDF or CSV, then click Export report to download the file.',
                ];
            }
            $topic = self::words($guide['title'].' '.$guide['description']);
            $onPage = count($pages) === 2 && $pages[0] !== '/help-center';
            $topicScore = ($onPage ? 2 : 0) + 3 * count(array_intersect($questionWords, $topic))
                + 2 * count(array_intersect($context, $topic));
            $matches = [];
            foreach ($guideSteps as $step) {
                if (!in_array($step['path'], $pages, true)) continue;
                $title = self::words($step['title']);
                $body = self::words($step['content']);
                $score = $topicScore + 4 * count(array_intersect($questionWords, $title))
                    + 2 * count(array_intersect($questionWords, $body))
                    + count(array_intersect($context, $title));
                if ($score >= 2) $matches[] = ['score'=>$score, 'step'=>$step];
            }
            if (!$matches) continue;
            usort($matches, static fn($a, $b) => $b['score'] <=> $a['score']);
            if ($matches[0]['score'] > $bestScore) {
                $bestScore = $matches[0]['score'];
                $bestSteps = array_column(array_slice($matches, 0, 3), 'step');
            }
        }
        return $bestSteps;
    }
}
