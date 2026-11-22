<?php

/** Normalizes legacy callable migrations and newer preflight/apply definitions. */
final class MigrationDefinition {
    public static function resolve(mixed $definition): array {
        if(is_callable($definition))return ['preflight'=>null,'apply'=>$definition];
        if(!is_array($definition)||!array_key_exists('apply',$definition)||!is_callable($definition['apply']))throw new RuntimeException('Invalid PHP migration definition');
        $preflight=$definition['preflight']??null;
        if($preflight!==null&&!is_callable($preflight))throw new RuntimeException('Invalid PHP migration preflight');
        foreach(array_keys($definition)as$key)if(!in_array($key,['preflight','apply'],true))throw new RuntimeException('Unsupported PHP migration definition field');
        return ['preflight'=>$preflight,'apply'=>$definition['apply']];
    }
}
