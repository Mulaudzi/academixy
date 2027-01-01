<?php
declare(strict_types=1);
// Offline only. Strict input checks fail the test if an identity or record is ever included.
final class LufunoGeminiClient
{
    private function check(string $key): void
    {
        if (PHP_SAPI!=='cli-server' || getenv('APP_ENV')!=='local' || getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1'
            || getenv('DB_NAME')!=='academixy_local_learning' || getenv('MAIL_TRANSPORT')!=='disabled'
            || getenv('MESSAGING_MODULE_ENABLED')!=='false' || ($_SERVER['REMOTE_ADDR']??'')!=='127.0.0.1'
            || $key!=='local-offline-stub') throw new LogicException('Isolation required.');
    }

    public function structured(string $instruction,array $input,string $key,string $provider,string $project=''):array
    {
        $this->check($key);
        if (array_keys($input)===['topic']) return ['questions'=>[
            ['type'=>'short','prompt'=>'Name the planet we live on.','marks'=>2,'accepted'=>['Earth'],'rubric'=>'Identify the correct planet.']]];
        if (array_keys($input)!==['questions'] || count($input['questions'])!==1 ||
            array_keys($input['questions'][0])!==['index','question','answer','rubric','maximum']) throw new LogicException('Unexpected provider context');
        $item=$input['questions'][0];
        $result=['index'=>0,'marks'=>1.5,'feedback'=>'Well reasoned. Add a supporting example.'];
        return ['scores'=>match ($item['answer']) {
            'unclear'=>[['index'=>0,'marks'=>null]],
            'invalid'=>[['index'=>0,'marks'=>999999]],
            'ambiguous'=>[$result,$result],
            default=>[$result]
        }];
    }
    public function answer(string $question,array $steps,string $key,string $provider,string $project='',array $history=[],string $page=''): ?string
    {
        $this->check($key);
        return 'This response is from the offline school test.';
    }
}
