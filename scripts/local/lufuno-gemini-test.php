<?php
declare(strict_types=1);
require __DIR__.'/../../api/services/LufunoGeminiClient.php';

function must(bool $valid, string $name): void
{
    if (!$valid) throw new RuntimeException($name);
}

$seen = [];
$response = json_encode(['candidates'=>[['finishReason'=>'STOP','content'=>['parts'=>[
    ['text'=>'Internal segment','thought'=>true],
    ['text'=>'Open School Inbox.'], ['text'=>'Choose Guardian requests.'],
]]]]], JSON_THROW_ON_ERROR);
$mock = static function (string $url, string $key, string $json) use (&$seen, $response): string {
    $seen[] = [$url, $key, json_decode($json, true, 512, JSON_THROW_ON_ERROR)];
    return $response;
};
$steps = [['title'=>'School Inbox','content'=>'Choose a linked learner and a request type.']];
$client = new LufunoGeminiClient($mock);
$answer = $client->answer('How do I ask about transport?', $steps, 'fake-key', 'ai_studio');
must($answer === "Open School Inbox.\nChoose Guardian requests.", 'Public parts preserve newlines');
must($seen[0][0] === 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', 'AI Studio endpoint');
must($seen[0][1] === 'fake-key' && !str_contains(json_encode($seen[0][2]), 'fake-key'), 'Key stays outside payload');
must(!isset($seen[0][2]['tools']), 'No provider tools');
must($client->answer('How do I enroll?', $steps, "bad\nkey", 'ai_studio') === null, 'Invalid key');
must($client->answer('How do I enroll?', $steps, 'fake-key', 'unknown') === null, 'Unknown provider');
must(count($seen) === 1, 'Invalid requests do not reach transport');
$client->answer('How do I enroll?', $steps, 'fake-key', 'vertex', 'fake-project');
must($seen[1][0] === 'https://aiplatform.googleapis.com/v1/projects/fake-project/locations/global/publishers/google/models/gemini-3.5-flash-lite:generateContent', 'Vertex endpoint');
$unavailable = new LufunoGeminiClient(static fn() => null);
must($unavailable->answer('How do I enroll?', $steps, 'fake-key', 'ai_studio') === null, 'Provider unavailable');
$filtered = new LufunoGeminiClient(static fn() => '{"candidates":[{"finishReason":"SAFETY"}]}');
must($filtered->answer('How do I enroll?', $steps, 'fake-key', 'ai_studio') === null, 'Filtered answer');
$client->answer('What if I decline it?', $steps, 'fake-key', 'ai_studio', history:[[
    'question'=>'How do I review a guardian request?', 'answer'=>'Open the School Inbox.',
]]);
$contents = $seen[2][2]['contents'];
must(array_column($contents, 'role') === ['user', 'model', 'user'], 'Native Gemini conversation roles');
must($contents[0]['parts'][0]['text'] === 'How do I review a guardian request?', 'User history retained');
must($contents[1]['parts'][0]['text'] === 'Open the School Inbox.', 'Assistant history retained');
$latest = json_decode($contents[2]['parts'][0]['text'], true, 512, JSON_THROW_ON_ERROR);
must($latest['question'] === 'What if I decline it?' && count($latest['guides']) === 1, 'Grounding supplied with follow-up');
echo "14 Gemini provider contract checks passed with offline fixtures.\n";
