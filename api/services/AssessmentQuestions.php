<?php
declare(strict_types=1);

final class AssessmentQuestions
{
    public const TYPES=['choice','boolean','blank','matching','short','long'];

    /** New attempts always have a pending marker until teacher release.
     * Legacy immediate results predate this marker and retain their prior visibility. */
    public static function released(array $attempt,array $settings,array $grades): bool
    {
        if (!array_key_exists('pending_review',$attempt) || $attempt['pending_review']!==null || !$grades || in_array(null,$grades,true)) return false;
        return !empty($attempt['reviewed_at']) || (!empty($settings['immediate']) && empty($attempt['focus_changes']));
    }

    private static function text(mixed $value, int $length): string
    {
        if (!is_string($value) || !mb_check_encoding($value,'UTF-8') || mb_strlen(trim($value))>$length) {
            throw new DomainException('A question or answer is too long or invalid',422);
        }
        return trim($value);
    }

    public static function prepare(mixed $input): array
    {
        if (!is_array($input) || !array_is_list($input) || count($input)<1 || count($input)>40) {
            throw new DomainException('An assessment needs 1 to 40 questions',422);
        }
        $questions=[];
        foreach ($input as $number=>$row) {
            $type=$row['type']??'';
            $prompt=self::text($row['prompt']??'',1500);
            $marks=$row['marks']??0;
            if (!in_array($type,self::TYPES,true) || $prompt==='' || (!is_float($marks)&&!is_int($marks)) || $marks<0.5 || $marks>100) {
                throw new DomainException('Check question '.($number+1).' and its marks',422);
            }
            $question=['type'=>$type,'prompt'=>$prompt,'marks'=>round($marks,2)];
            if ($type==='choice') {
                $options=$row['options']??[];
                if (!is_array($options)||!array_is_list($options)||count($options)<2||count($options)>8) {
                    throw new DomainException('Each multiple-choice question needs 2 to 8 options',422);
                }
                $options=array_map(static fn($v)=>self::text($v,300),$options);
                $key=$row['key']??null;
                if (in_array('',$options,true)||count(array_unique(array_map([self::class,'normalise'],$options)))!==count($options)
                    || !is_int($key)||!isset($options[$key])) throw new DomainException('Provide distinct choices and select the correct one',422);
                $question+=['options'=>$options,'key'=>$key];
            } elseif ($type==='boolean') {
                if (!is_bool($row['key']??null)) throw new DomainException('Set the correct true or false answer',422);
                $question['key']=$row['key'];
            } elseif ($type==='matching') {
                $pairs=$row['pairs']??null;
                if (!is_array($pairs)||!array_is_list($pairs)||count($pairs)<2||count($pairs)>8) throw new DomainException('Provide 2 to 8 matching pairs',422);
                $left=[];$right=[];
                foreach ($pairs as $pair) {
                    $left[]=self::text($pair['left']??'',180);
                    $right[]=self::text($pair['right']??'',180);
                }
                if (in_array('',$left,true)||in_array('',$right,true)
                    || count(array_unique(array_map([self::class,'normalise'],$left)))!==count($left)
                    || count(array_unique(array_map([self::class,'normalise'],$right)))!==count($right)) {
                    throw new DomainException('Matching prompts and answers must be distinct and nonempty',422);
                }
                $choices=$right;
                usort($choices,static fn($a,$b)=>strcmp(hash('sha256',$a),hash('sha256',$b)));
                $question+=['left'=>$left,'options'=>$choices,'key'=>array_map(static fn($answer)=>array_search($answer,$choices,true),$right)];
            } elseif ($type==='blank' || $type==='short') {
                $answers=$row['accepted']??[];
                if (!is_array($answers)||!array_is_list($answers)||count($answers)>12
                    || ($type==='blank'&&!$answers)) throw new DomainException('Set acceptable answers for each blank',422);
                $answers=array_values(array_unique(array_filter(array_map(static fn($v)=>self::text($v,300),$answers),static fn($v)=>$v!=='')));
                if ($type==='blank'&&!$answers) throw new DomainException('Set an accepted answer for each blank',422);
                $question['accepted']=$answers;
                $question['case_sensitive']=($row['case_sensitive']??false)===true;
                $question['spacing_sensitive']=($row['spacing_sensitive']??false)===true;
            }
            if ($type==='short'||$type==='long') $question['rubric']=self::text($row['rubric']??'',1500);
            $questions[]=$question;
        }
        return $questions;
    }

    public static function normalise(string $value): string
    {
        if (class_exists('Normalizer')) $value=Normalizer::normalize($value,Normalizer::FORM_KC) ?: $value;
        return mb_strtolower(trim((string)preg_replace('/\s+/u',' ',$value)),'UTF-8');
    }

    private static function accepted(array $q,string $response): bool
    {
        $canonical=static function(string $text) use ($q): string {
            if (class_exists('Normalizer')) $text=Normalizer::normalize($text,Normalizer::FORM_KC) ?: $text;
            if (empty($q['spacing_sensitive'])) $text=(string)preg_replace('/\s+/u',' ',$text);
            return empty($q['case_sensitive']) ? mb_strtolower(trim($text),'UTF-8') : trim($text);
        };
        return in_array($canonical($response),array_map($canonical,$q['accepted']),true);
    }

    public static function prompts(array $questions): array
    {
        return array_map(static fn($row)=>array_intersect_key($row,array_flip(['type','prompt','marks','options','left','case_sensitive','spacing_sensitive'])),$questions);
    }

    public static function answers(array $questions, mixed $input): array
    {
        if (!is_array($input)||!array_is_list($input)||count($input)>count($questions)) {
            throw new DomainException('Assessment answers do not match these questions',422);
        }
        $answers=[];
        foreach ($questions as $i=>$question) {
            $value=$input[$i]??null;
            if ($value===null) { $answers[]=null; continue; }
            switch ($question['type']) {
                case 'choice':
                    if (!is_int($value)||!isset($question['options'][$value])) throw new DomainException('Invalid option',422);
                    break;
                case 'boolean':
                    if (!is_bool($value)) throw new DomainException('Invalid true or false answer',422);
                    break;
                case 'matching':
                    if (!is_array($value)||!array_is_list($value)||count($value)!==count($question['left'])) throw new DomainException('Invalid matching answers',422);
                    foreach ($value as $option) if ($option!==null&&(!is_int($option)||!isset($question['options'][$option]))) throw new DomainException('Invalid matching answer',422);
                    break;
                default:
                    $value=self::text($value,$question['type']==='long'?5000:1000);
            }
            $answers[]=$value;
        }
        return $answers;
    }

    public static function grade(array $questions, array $answers): array
    {
        $grades=[];
        foreach ($questions as $i=>$q) {
            $a=$answers[$i]??null;
            if ($a===null || $a==='') { $grades[]=0; continue; }
            $grades[]=match ($q['type']) {
                'choice','boolean' => $a===$q['key'] ? $q['marks'] : 0,
                'matching' => round($q['marks']*count(array_filter($q['key'],static fn($key,$index)=>$key===$a[$index],ARRAY_FILTER_USE_BOTH))/count($q['key']),2),
                'blank' => self::accepted($q,$a)?$q['marks']:0,
                'short' => self::accepted($q,$a)?$q['marks']:null,
                'long' => null,
            };
        }
        return $grades;
    }
}
