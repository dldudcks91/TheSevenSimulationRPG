Set-Location $PSScriptRoot
$lang = $args[0]; if (-not $lang) { $lang = 'en' }
python rec_battle.py "b5_$lang" 5051 55 2 $lang "warrior:1:0,mage:0:0,archer:1:2" normal 1.0 1.5
python rec_battle.py "b4_$lang" 4051 55 2 $lang "knight:2:2,mage:1:1,priest:1:0" normal 1.0 1.5
python rec_battle.py "b3_$lang" 3051 55 2 $lang "warrior:2:0,mage:2:2,archer:2:2" normal 1.0 1.5
python rec_battle.py "b2_$lang" 2051 55 2 $lang "knight:0:2,priest:2:1,archer:0:0" normal 1.0 1.5
python rec_battle.py "b1_$lang" 1051 55 2 $lang "warrior:0:0,mage:1:0,priest:0:2" nightmare 1.0 1.5
