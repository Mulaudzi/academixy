<?php
declare(strict_types=1);

final class LearningAssessmentDraft {
    private const TOPICS = [
        'fractions'=>'Fractions and equivalent fractions',
        'algebra'=>'Linear equations',
        'ecosystems'=>'Ecosystems and food webs',
        'electricity'=>'Electric circuits',
        'comprehension'=>'Reading comprehension using a short original passage',
    ];

    public static function settings(): ?array {
        $key = (string)getenv('ACADEMIXY_OPENAI_API_KEY');
        $model = (string)getenv('ACADEMIXY_OPENAI_MODEL');
        if (getenv('ACADEMIXY_AI_DRAFTS_ENABLED') !== 'true' || strlen($key) < 20
            || preg_match('/\s/', $key) || !preg_match('/\A[a-z0-9][a-z0-9._-]{1,70}\z/', $model)
            || !function_exists('curl_init')) return null;
        return ['key'=>$key,'model'=>$model];
    }

    public static function selection(array $input): array {
        $topic = $input['topic'] ?? null;
        $grade = $input['grade'] ?? null;
        $kind = $input['kind'] ?? null;
        if (!is_string($topic) || !isset(self::TOPICS[$topic]) || !is_int($grade) || $grade < 4 || $grade > 12
            || !in_array($kind,['test','exam'],true) || array_diff(array_keys($input),['class_code','topic','grade','kind'])) {
            throw new DomainException('Choose a supported topic, grade and assessment type',422);
        }
        return ['topic'=>self::TOPICS[$topic],'grade'=>$grade,'kind'=>$kind];
    }

    public static function request(array $selection, array $settings): string {
        $handle = curl_init('https://api.openai.com/v1/responses');
        if (!$handle) throw new DomainException('Assessment drafting is unavailable',503);
        $response = '';
        try {
            $body = json_encode([
                'model'=>$settings['model'],'store'=>false,'max_output_tokens'=>1400,
                'instructions'=>'Draft a school assessment for teacher review. Use original examples, five questions, explicit question marks, and a separate answer key and marking rubric that add up to the same total. Use plain text. Do not use learner data, email addresses or actual school names.',
                'input'=>'Grade '.$selection['grade'].' '.$selection['kind'].' on '.$selection['topic'].'.',
            ],JSON_THROW_ON_ERROR);
            if (!curl_setopt_array($handle,[
                CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>$body,CURLOPT_HTTPHEADER=>[
                    'Authorization: Bearer '.$settings['key'],'Content-Type: application/json',
                ],
                CURLOPT_TIMEOUT=>24,CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_PROXY=>'',CURLOPT_FOLLOWLOCATION=>false,
                CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,
                CURLOPT_WRITEFUNCTION=>static function ($curl, string $chunk) use (&$response): int {
                    if (strlen($response)+strlen($chunk) > 65536) return 0;
                    $response .= $chunk;
                    return strlen($chunk);
                },
            ]) || curl_exec($handle) === false || curl_getinfo($handle,CURLINFO_RESPONSE_CODE) !== 200) {
                throw new DomainException('Assessment drafting is unavailable',503);
            }
        } finally {
            curl_close($handle);
        }
        $result = json_decode($response,true);
        if (($result['status'] ?? '') !== 'completed' || !is_array($result['output'] ?? null)) {
            throw new DomainException('The draft could not be completed',503);
        }
        $parts = [];
        foreach ($result['output'] as $item) {
            if (($item['type'] ?? '') !== 'message' || ($item['role'] ?? '') !== 'assistant' || !is_array($item['content'] ?? null)) continue;
            foreach ($item['content'] as $content) {
                if (($content['type'] ?? '') === 'output_text' && is_string($content['text'] ?? null)) $parts[] = $content['text'];
            }
        }
        $draft = trim(implode("\n",$parts));
        if ($draft === '' || strlen($draft) > 16000) throw new DomainException('The draft could not be completed',503);
        return $draft;
    }
}
